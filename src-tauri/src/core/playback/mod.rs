//! Sample playback, owned by the backend.
//!
//! This replaces a Web Audio engine that could not be trusted and could not
//! be measured. On WKWebView an `AudioContext` will sit in `running`, keep
//! its clock to three decimal places, report an unchanged output device and
//! show signal on a tap in its own graph, while rendering to nothing — and
//! the analyser that would have caught it sits before the destination by
//! construction, so no instrument available inside the webview can tell that
//! state apart from health. Four releases of detection and rebuild logic were
//! written against that, and each one was routed around.
//!
//! Here the output device is held directly. There is no state to infer: the
//! host says which device is default, cpal says whether the stream opened,
//! and the frame counter in the callback is the playhead rather than a proxy
//! for it.
//!
//! The webview keeps its own Web Audio path for browser mode, where the
//! library is served over the network and this process's speakers are the
//! wrong ones.

mod cache;
mod decode;
pub mod editor;
mod filter;
mod output;
mod synth;
mod transport;

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use crossbeam_channel::{bounded, Receiver, Sender};
use parking_lot::{Condvar, Mutex};
use serde::Serialize;

use crate::error::{Result, StackError};
use cache::Cache;
use decode::Samples;
use editor::Editor;
use output::{Cmd, DeviceCmd, Shared};
pub use synth::MidiNote;
pub use transport::Ticket;
use transport::TransportGate;

/// Commands queued toward the audio thread before one is dropped.
const CMD_QUEUE: usize = 64;
/// Finished buffers waiting to be freed off the realtime thread.
const GARBAGE_QUEUE: usize = 64;
/// How long `play` will wait for the device to come up from cold.
///
/// Sized from measurement, not taste: rebuilding onto AirPods or a USB
/// interface took up to 2.6s in a real log, and the old 1500ms ceiling meant
/// a click during one of those returned "no audio output device" for a device
/// that was simply still opening. A hard failure does not wait this out —
/// `device_rate` returns as soon as the device thread reports one.
const DEVICE_WAIT: Duration = Duration::from_millis(3500);
/// How long a second caller waits for an in-flight decode of the same file
/// before giving up and decoding it itself. A ceiling, not an expectation:
/// the longest decode measured on a real library is a few hundred ms.
const DECODE_WAIT: Duration = Duration::from_secs(10);

/// Everything the frontend needs to draw the transport.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackState {
    pub playing: bool,
    pub path: Option<String>,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub generation: u64,
    pub ended_generation: u64,
    /// The newest browser transport command applied, and the one in force
    /// when `ended_generation` ran out. See `Cmd::Mark`.
    pub transport_seq: u64,
    pub ended_seq: u64,
    pub device_name: String,
    pub device_rate: u32,
    pub device_failed: bool,
    pub cached: usize,
    pub cached_bytes: usize,
    /// True while the sample editor is the one sounding, so the browser's
    /// transport knows these position reports are not about it.
    pub editor_owns: bool,
}

pub struct Player {
    cmd: Sender<Cmd>,
    device: Sender<DeviceCmd>,
    shared: Arc<Shared>,
    cache: Mutex<Cache>,
    generation: AtomicU64,
    current: Mutex<Option<(PathBuf, f64)>>,
    /// Paths being decoded right now, so the same file is never decoded twice
    /// at once.
    ///
    /// `samples_for` releases the cache lock before decoding, which is right
    /// for throughput and is also what made the duplicate possible: every
    /// arrow press calls `playBuffer(path)` and then `prefetchAround(...)`
    /// whose list starts at the same index, so two `spawn_blocking` tasks
    /// reached `decode` for one file, both missed the cache because neither
    /// had inserted yet, and both paid the full decode and resample. One of
    /// the two was pure waste, and it was competing with the click.
    inflight: Mutex<HashSet<PathBuf>>,
    inflight_done: Condvar,
    /// The sample editor shares this output, and only one of them sounds at
    /// a time — opening the editor pauses the browser's playback anyway.
    editor: Editor,
    /// Orders the browser transport's commands; see `transport`.
    transport: TransportGate,
}

impl Player {
    pub fn new() -> Arc<Self> {
        let shared = Arc::new(Shared::new());
        let (cmd_tx, cmd_rx) = bounded::<Cmd>(CMD_QUEUE);
        let (garbage_tx, garbage_rx) = bounded::<Arc<Samples>>(GARBAGE_QUEUE);
        let device = output::spawn(shared.clone(), cmd_rx, garbage_tx);

        // Buffers finished with on the audio thread are freed here, where a
        // deallocation costs nobody a glitch.
        std::thread::Builder::new()
            .name("stack-audio-gc".into())
            .spawn(move || drain_garbage(&garbage_rx))
            .expect("spawn audio gc");

        Arc::new(Self {
            editor: Editor::new(cmd_tx.clone(), shared.clone()),
            cmd: cmd_tx,
            device,
            shared,
            cache: Mutex::new(Cache::new()),
            generation: AtomicU64::new(0),
            current: Mutex::new(None),
            inflight: Mutex::new(HashSet::new()),
            inflight_done: Condvar::new(),
            transport: TransportGate::new(),
        })
    }

    pub fn editor(&self) -> &Editor {
        &self.editor
    }

    /// The device's rate, waiting briefly for the stream to come up cold.
    pub fn output_rate(&self) -> Result<u32> {
        self.device_rate()
    }

    /// The device's rate, waiting for the stream to come up or be rebuilt.
    fn device_rate(&self) -> Result<u32> {
        let deadline = Instant::now() + DEVICE_WAIT;
        loop {
            let rate = self.shared.device_rate.load(Ordering::Acquire);
            if rate > 0 {
                return Ok(rate);
            }
            // A device the host refused to open is not going to appear by
            // waiting; only a rebuild in progress is worth the window.
            if self.shared.device_failed.load(Ordering::Acquire) {
                return Err(StackError::Other("no audio output device".into()));
            }
            if Instant::now() >= deadline {
                return Err(StackError::Other("no audio output device".into()));
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    /// Decode if needed and return the samples, at the device's current rate.
    fn samples_for(&self, path: &PathBuf) -> Result<Arc<Samples>> {
        let rate = self.device_rate()?;
        loop {
            {
                let mut cache = self.cache.lock();
                // A device change that moves the rate invalidates every
                // decoded buffer, because the callback copies frames rather
                // than converting them.
                cache.retune(rate);
                if cache.is_undecodable(path) {
                    return Err(StackError::Other("file cannot be decoded".into()));
                }
                if let Some(hit) = cache.get(path) {
                    return Ok(hit);
                }
            }

            // Claim the decode, or wait for whoever already has it and then
            // re-check the cache. The wait is bounded: if the thread holding
            // the claim dies, a waiter decodes it itself rather than hanging
            // the play that is sitting on this call.
            let mut inflight = self.inflight.lock();
            if inflight.contains(path) {
                self.inflight_done
                    .wait_for(&mut inflight, DECODE_WAIT);
                continue;
            }
            inflight.insert(path.clone());
            drop(inflight);
            break;
        }

        let decoded = decode::decode(path, rate, decode::Quality::Preview);
        match &decoded {
            Ok(samples) => self.cache.lock().insert(path.clone(), samples.clone()),
            Err(_) => self.cache.lock().mark_undecodable(path.clone()),
        }
        self.inflight.lock().remove(path);
        self.inflight_done.notify_all();
        decoded
    }

    /// Start `path` at `offset_sec`. Blocking: call it off the UI thread.
    ///
    /// With a ticket, a play that is already older than an accepted command
    /// is refused, and one overtaken while it decoded is dropped rather than
    /// sent — either way it answers `superseded`, which the frontend expects.
    pub fn play(
        &self,
        path: PathBuf,
        offset_sec: f64,
        ticket: Option<Ticket>,
    ) -> Result<PlaybackState> {
        if !self.transport.admit(ticket) {
            return Err(superseded());
        }
        let samples = self.samples_for(&path)?;
        let rate = samples.rate.max(1);
        let start = (offset_sec.max(0.0) * f64::from(rate)) as usize;
        // An offset at or past the end means play it again, not play silence.
        let start = if start >= samples.frames() { 0 } else { start };
        let duration = samples.duration_secs();

        self.transport
            .if_current(ticket, || -> Result<()> {
                let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
                self.send(Cmd::Play {
                    samples,
                    start_frame: start,
                    generation,
                })?;
                self.mark(ticket)?;
                *self.current.lock() = Some((path, duration));
                Ok(())
            })
            .ok_or_else(superseded)??;
        Ok(self.state())
    }

    /// Render a MIDI performance and play it.
    ///
    /// It goes through the same mixer as a sample, so it inherits the start
    /// and stop ramps, the exact playhead, seek, pause and the end event. The
    /// render is why this is blocking: call it off the UI thread.
    pub fn play_midi(
        &self,
        notes: &[MidiNote],
        duration_sec: f64,
        offset_sec: f64,
        ticket: Option<Ticket>,
    ) -> Result<PlaybackState> {
        if !self.transport.admit(ticket) {
            return Err(superseded());
        }
        let rate = self.device_rate()?;
        // Rendered from the top, then started partway in. Rendering from the
        // offset instead would make every reported position relative to it,
        // so the playhead would read zero after a seek and the UI would have
        // to carry the difference around. It also sounds better: a note
        // struck before the seek point is heard mid-decay rather than
        // clipped out of existence.
        let samples = Arc::new(synth::render(notes, duration_sec, 0.0, rate));
        let start_frame = (offset_sec.max(0.0) * f64::from(rate)) as usize;
        self.transport
            .if_current(ticket, || -> Result<()> {
                let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
                self.send(Cmd::Play {
                    samples,
                    start_frame,
                    generation,
                })?;
                self.mark(ticket)?;
                // The piece's length, not the buffer's. The render runs past
                // the end so the final notes decay instead of being cut off,
                // and a progress bar that counted that tail would never reach
                // its end.
                *self.current.lock() = Some((PathBuf::from("<midi>"), duration_sec));
                Ok(())
            })
            .ok_or_else(superseded)??;
        Ok(self.state())
    }

    /// A short sine, straight into the mixer.
    ///
    /// It decodes nothing and reads no file, so it answers exactly one
    /// question: is the output device producing sound at all? That was never
    /// separable from "can this sample be decoded and started" while the
    /// webview owned playback.
    pub fn test_tone(&self) -> Result<PlaybackState> {
        let rate = self.device_rate()?;
        let frames = (rate as usize * 3) / 10;
        let mut data = Vec::with_capacity(frames * 2);
        for f in 0..frames {
            let t = f as f64 / f64::from(rate);
            // Decaying, so the tone cannot itself be mistaken for a click.
            let env = 1.0 - (f as f64 / frames as f64);
            let v = ((t * 440.0 * std::f64::consts::TAU).sin() * 0.25 * env) as f32;
            data.push(v);
            data.push(v);
        }
        let samples = Arc::new(Samples {
            data,
            channels: 2,
            rate,
        });
        let duration = samples.duration_secs();
        let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        self.send(Cmd::Play {
            samples,
            start_frame: 0,
            generation,
        })?;
        *self.current.lock() = Some((PathBuf::from("<test tone>"), duration));
        Ok(self.state())
    }

    /// Decode ahead of a press, without disturbing what is playing.
    pub fn prefetch(&self, path: PathBuf) -> Result<()> {
        self.samples_for(&path).map(|_| ())
    }

    /// A stale stop, pause, resume or seek is ignored rather than refused:
    /// the command that overtook it already says what the user wants.
    pub fn stop(&self, ticket: Option<Ticket>) -> Result<()> {
        self.transport
            .run(ticket, || {
                *self.current.lock() = None;
                self.send(Cmd::Stop)?;
                self.mark(ticket)
            })
            .unwrap_or(Ok(()))
    }

    pub fn pause(&self, ticket: Option<Ticket>) -> Result<()> {
        self.transport
            .run(ticket, || {
                self.send(Cmd::Pause)?;
                self.mark(ticket)
            })
            .unwrap_or(Ok(()))
    }

    pub fn resume(&self, ticket: Option<Ticket>) -> Result<()> {
        self.transport
            .run(ticket, || {
                self.send(Cmd::Resume)?;
                self.mark(ticket)
            })
            .unwrap_or(Ok(()))
    }

    pub fn seek(&self, position_sec: f64, ticket: Option<Ticket>) -> Result<()> {
        let rate = self.shared.device_rate.load(Ordering::Acquire).max(1);
        let frame = (position_sec.max(0.0) * f64::from(rate)) as usize;
        self.transport
            .run(ticket, || {
                self.send(Cmd::Seek(frame))?;
                self.mark(ticket)
            })
            .unwrap_or(Ok(()))
    }

    /// Queue the marker that says `ticket`'s command has been applied.
    fn mark(&self, ticket: Option<Ticket>) -> Result<()> {
        match ticket {
            Some(t) => self.send(Cmd::Mark(t.seq)),
            None => Ok(()),
        }
    }

    pub fn set_volume(&self, volume: f32) -> Result<()> {
        self.send(Cmd::Volume(volume))
    }

    /// Repeat whatever the browser is playing, until told otherwise.
    ///
    /// The flag lives on the mixer, not on the voice, so it survives moving
    /// to the next sample — which is the point of it.
    pub fn set_loop(&self, enabled: bool) -> Result<()> {
        self.send(Cmd::Loop(enabled))
    }

    /// Drop decoded buffers for files that have left the disk or changed.
    pub fn forget(&self, paths: &[PathBuf]) {
        self.cache.lock().forget(paths);
    }

    /// Rebuild the output stream. The device thread does this by itself when
    /// the default moves; this is for a user asking explicitly.
    pub fn reopen_device(&self) -> Result<()> {
        self.device
            .send(DeviceCmd::Rebuild)
            .map_err(|_| StackError::Other("audio thread is gone".into()))
    }

    pub fn state(&self) -> PlaybackState {
        // Read before anything else: whatever this says has been applied is
        // then guaranteed to be reflected in the fields read after it, so a
        // report is never labelled newer than the state it describes.
        let transport_seq = self.shared.transport_seq.load(Ordering::Acquire);
        let ended_generation = self.shared.ended.load(Ordering::Acquire);
        let ended_seq = self.shared.ended_seq.load(Ordering::Acquire);
        let rate = self.shared.device_rate.load(Ordering::Acquire);
        let frame = self.shared.frame.load(Ordering::Acquire);
        let current = self.current.lock().clone();
        let (cached, cached_bytes) = self.cache.lock().stats();
        PlaybackState {
            playing: self.shared.playing.load(Ordering::Acquire),
            path: current.as_ref().map(|(p, _)| p.to_string_lossy().into_owned()),
            position_sec: if rate > 0 {
                frame as f64 / f64::from(rate)
            } else {
                0.0
            },
            duration_sec: current.map_or(0.0, |(_, d)| d),
            generation: self.generation.load(Ordering::Acquire),
            ended_generation,
            transport_seq,
            ended_seq,
            device_name: self.shared.device_name.lock().clone(),
            device_rate: rate,
            device_failed: self.shared.device_failed.load(Ordering::Acquire),
            cached,
            cached_bytes,
            editor_owns: self.shared.editor_owns.load(Ordering::Acquire),
        }
    }

    fn send(&self, cmd: Cmd) -> Result<()> {
        self.cmd
            .try_send(cmd)
            .map_err(|e| StackError::Other(format!("audio command queue: {e}")))
    }
}

fn superseded() -> StackError {
    StackError::Other("superseded by a newer transport command".into())
}

fn drain_garbage(rx: &Receiver<Arc<Samples>>) {
    while rx.recv().is_ok() {
        // Dropped here, on purpose, off the realtime thread.
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use output::TestMixer;

    const RATE: u32 = 48_000;

    /// A player wired to a mixer the test drives by hand, with `path`
    /// already decoded: two seconds of tone.
    fn rig(path: &PathBuf) -> (Arc<Player>, TestMixer, Arc<Shared>) {
        let shared = Arc::new(Shared::new());
        shared.device_rate.store(RATE, Ordering::Release);
        let (cmd_tx, cmd_rx) = bounded::<Cmd>(CMD_QUEUE);
        let (device_tx, _device_rx) = bounded::<DeviceCmd>(1);
        let player = Arc::new(Player {
            editor: Editor::new(cmd_tx.clone(), shared.clone()),
            cmd: cmd_tx,
            device: device_tx,
            shared: shared.clone(),
            cache: Mutex::new(Cache::new()),
            generation: AtomicU64::new(0),
            current: Mutex::new(None),
            inflight: Mutex::new(HashSet::new()),
            inflight_done: Condvar::new(),
            transport: TransportGate::new(),
        });
        cache_tone(&player, path, 2.0, 440.0);
        let mixer = TestMixer::new(shared.clone(), cmd_rx, RATE);
        (player, mixer, shared)
    }

    fn cache_tone(player: &Player, path: &PathBuf, seconds: f64, freq: f32) {
        let frames = (f64::from(RATE) * seconds) as usize;
        let mut data = Vec::with_capacity(frames * 2);
        for f in 0..frames {
            let v = (std::f32::consts::TAU * freq * f as f32 / RATE as f32).sin() * 0.8;
            data.push(v);
            data.push(v);
        }
        let mut cache = player.cache.lock();
        cache.retune(RATE);
        cache.insert(
            path.clone(),
            Arc::new(Samples {
                data,
                channels: 2,
                rate: RATE,
            }),
        );
    }

    fn ticket(seq: u64) -> Option<Ticket> {
        Some(Ticket { session: 1, seq })
    }

    fn position(shared: &Shared) -> f64 {
        shared.frame.load(Ordering::Acquire) as f64 / f64::from(RATE)
    }

    /// Clicking the waveform while a sample plays sent `audio_stop` then
    /// `audio_play`. They are separate IPC requests run as separate async
    /// tasks, so the backend can receive them the other way round — and a
    /// stop applied after the play silences the seek it was meant to prepare.
    #[test]
    fn a_stop_delivered_after_a_newer_play_does_not_silence_it() {
        let path = PathBuf::from("seek.wav");
        let (player, mut mixer, shared) = rig(&path);
        player.play(path.clone(), 1.0, ticket(2)).unwrap();
        player.stop(ticket(1)).unwrap();
        let peak = mixer.drive(4);
        assert!(peak > 0.1, "the seek was silenced, peak {peak}");
        assert!(shared.playing.load(Ordering::Acquire), "playback stopped");
        let at = position(&shared);
        assert!((1.0..1.2).contains(&at), "playhead at {at}, wanted ~1.0");
    }

    /// Two clicks in quick succession: the second one is where the user
    /// wants to be. Delivered out of order, the first one used to win.
    #[test]
    fn an_older_seek_delivered_late_does_not_move_the_playhead_back() {
        let path = PathBuf::from("seek.wav");
        let (player, mut mixer, shared) = rig(&path);
        player.play(path.clone(), 1.5, ticket(2)).unwrap();
        assert!(player.play(path.clone(), 0.25, ticket(1)).is_err());
        mixer.drive(4);
        let at = position(&shared);
        assert!((1.5..1.7).contains(&at), "playhead at {at}, wanted ~1.5");
    }

    /// A stale play arriving after pause must not restart playback.
    #[test]
    fn a_stale_play_after_pause_keeps_playback_paused() {
        let path = PathBuf::from("seek.wav");
        let (player, mut mixer, shared) = rig(&path);
        player.play(path.clone(), 0.5, ticket(1)).unwrap();
        mixer.drive(2);
        player.pause(ticket(3)).unwrap();
        assert!(player.play(path.clone(), 1.0, ticket(2)).is_err());
        let peak = mixer.drive(4);
        assert_eq!(peak, 0.0, "stale play produced sound while paused");
        assert!(!shared.playing.load(Ordering::Acquire), "playback unpaused");
        assert_eq!(player.state().transport_seq, 3);
    }

    /// Seeking while paused updates the paused position without unpausing,
    /// and a stale seek arriving late cannot drag it back.
    #[test]
    fn seeking_while_paused_respects_last_intent_and_stays_paused() {
        let path = PathBuf::from("seek.wav");
        let (player, mut mixer, shared) = rig(&path);
        player.play(path.clone(), 0.2, ticket(1)).unwrap();
        mixer.drive(2);
        player.pause(ticket(2)).unwrap();
        mixer.drive(1);
        player.seek(1.4, ticket(4)).unwrap();
        player.seek(0.3, ticket(3)).unwrap();
        let peak = mixer.drive(2);
        assert_eq!(peak, 0.0, "seek while paused should not produce sound");
        assert!(!shared.playing.load(Ordering::Acquire), "seek unpaused playback");
        let at = position(&shared);
        assert!((1.39..1.41).contains(&at), "paused playhead at {at}, wanted ~1.4");
        assert_eq!(player.state().transport_seq, 4);
    }

    /// Play followed immediately by pause in the same mixer drain must report
    /// the play's start offset, not the previous voice's frame.
    #[test]
    fn play_followed_immediately_by_pause_reports_start_frame() {
        let path = PathBuf::from("seek.wav");
        let (player, mut mixer, shared) = rig(&path);
        player.play(path.clone(), 1.8, ticket(1)).unwrap();
        mixer.drive(2);
        player.play(path.clone(), 0.4, ticket(2)).unwrap();
        player.pause(ticket(3)).unwrap();
        mixer.drive(1);
        assert!(!shared.playing.load(Ordering::Acquire));
        let at = position(&shared);
        assert!((0.39..0.41).contains(&at), "playhead at {at}, wanted ~0.4");
        assert_eq!(player.state().transport_seq, 3);
    }

    /// Switching tracks: a stale play for Track A must not overwrite Track B.
    #[test]
    fn a_stale_play_for_another_track_does_not_displace_current_track() {
        let track_a = PathBuf::from("a.wav");
        let track_b = PathBuf::from("b.wav");
        let (player, mut mixer, _shared) = rig(&track_a);
        cache_tone(&player, &track_b, 1.0, 880.0);

        player.play(track_b.clone(), 0.5, ticket(2)).unwrap();
        assert!(player.play(track_a.clone(), 0.1, ticket(1)).is_err());
        mixer.drive(4);
        let state = player.state();
        assert_eq!(state.path.as_deref(), Some("b.wav"));
        assert!(state.playing);
        assert_eq!(state.transport_seq, 2);
        assert!((0.5..0.7).contains(&state.position_sec));
    }

    /// When a voice runs to its end, `ended_seq` records the transport command
    /// that was active when it ended.
    #[test]
    fn ended_seq_records_the_command_that_was_playing() {
        let path = PathBuf::from("short.wav");
        let (player, mut mixer, _shared) = rig(&path);
        cache_tone(&player, &path, 0.05, 440.0);
        player.play(path.clone(), 0.0, ticket(7)).unwrap();
        mixer.drive(20);
        let state = player.state();
        assert!(!state.playing);
        assert!(state.ended_generation > 0);
        assert_eq!(state.ended_seq, 7);
    }
}
