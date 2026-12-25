// Regression: clicking the waveform while a sample plays on the desktop
// engine. Run with `node --test scripts/tests/backendEngine.seek.test.mjs`.
//
// The engine talks to Rust over IPC requests that are not ordered with
// respect to each other, and the backend pushes the playhead ten times a
// second. A click therefore races: position frames and end-of-sample events
// produced *before* the backend applied the seek can arrive *after* the
// frontend made it. Each of those used to be taken at face value — the
// playhead snapped back to where it was, or playback was declared over and
// the transport paused (the "intermittent stop").
//
// The fake backend below tags every frame with the transport sequence it had
// applied when the frame was produced, as the real one does.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const mock = join(here, 'mocks', 'tauri.mjs');

// Browser globals the engine touches.
// Timers are unref'd so an engine left "playing" at the end of a test (its
// playhead ticker, its silence watchdog) does not keep the process alive.
const unrefTimeout = (fn, ms) => {
  const t = setTimeout(fn, ms);
  t.unref();
  return t;
};
globalThis.window = { setTimeout: unrefTimeout, clearTimeout };
globalThis.requestAnimationFrame = (fn) => unrefTimeout(() => fn(performance.now()), 16);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

// Bundled in memory (no temp files) and imported as a data: URL. The tauri
// modules stay external, pointing at the mock by file URL, so the engine and
// this test share one instance of it.
const bundle = await build({
  write: false,
  stdin: {
    contents: `export { BackendEngine } from ${JSON.stringify(join(root, 'src/services/audio/backendEngine.ts'))};`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
  plugins: [
    {
      name: 'tauri-mock',
      setup(b) {
        b.onResolve({ filter: /^@tauri-apps\/api\/(core|event)$/ }, () => ({
          path: pathToFileURL(mock).href,
          external: true,
        }));
      },
    },
  ],
});
const code = bundle.outputFiles[0].text;
const { BackendEngine } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
);
const ipc = await import(pathToFileURL(mock).href);

const PATH = '/library/loop.wav';
const DURATION = 4;

/** What the backend replies to any transport command. */
function state(over = {}) {
  return {
    playing: true,
    path: PATH,
    positionSec: 0,
    durationSec: DURATION,
    generation: 1,
    endedGeneration: 0,
    deviceName: 'test',
    deviceRate: 48000,
    deviceFailed: false,
    cached: 1,
    cachedBytes: 1,
    ...over,
  };
}

/** The most recent IPC call of this kind, and its sequence number (if any). */
function last(cmd) {
  const found = [...ipc.calls].reverse().find((c) => c.cmd === cmd);
  assert.ok(found, `no ${cmd} was sent`);
  return found;
}
const seqOf = (call) => call.args.seq;

function frame(positionSec, playing, seq) {
  ipc.emit('stack://audio-position', {
    positionSec,
    durationSec: DURATION,
    playing,
    editor: false,
    seq,
  });
}

async function engineAt(position) {
  const engine = new BackendEngine();
  await new Promise((r) => setTimeout(r, 0)); // let `bind()` register its listeners
  const times = [];
  let ended = 0;
  engine.onTimeUpdate = (t) => times.push(t);
  engine.onEnded = () => {
    ended += 1;
  };
  // A sample is already playing and the backend has reported it at `position`.
  assert.equal(engine.playBuffer(PATH, 0), true);
  const first = last('audio_play');
  first.resolve(state());
  await Promise.resolve();
  frame(position, true, seqOf(first));
  return { engine, times, endedCount: () => ended, first };
}

/** The click: exactly what the seek handler asks of the engine. */
function clickAt(engine, seconds) {
  if (!('replacesOnPlay' in engine && engine.replacesOnPlay)) engine.stop();
  return engine.playBuffer(PATH, seconds);
}

beforeEach(() => ipc.reset());

test('a frame produced before the seek landed does not drag the playhead back', async () => {
  const { engine, first } = await engineAt(3.0);
  clickAt(engine, 0.5);
  // In flight when the click happened: the old voice, still at 3.1s.
  frame(3.1, true, seqOf(first));
  const at = engine.getCurrentTime();
  assert.ok(at >= 0.5 && at < 0.7, `playhead at ${at}, wanted ~0.5`);
  assert.equal(engine.isPlayingPath(PATH), true);
});

test('a stopped frame from between stop and play does not halt the seek', async () => {
  const { engine } = await engineAt(3.0);
  engine.stop();
  const stopSeq = seqOf(last('audio_stop'));
  engine.playBuffer(PATH, 0.5);
  // The backend applied the stop, reported it, then applied the play.
  frame(0, false, stopSeq);
  assert.equal(engine.isPlayingPath(PATH), true, 'engine thinks playback stopped');
  const at = engine.getCurrentTime();
  assert.ok(at >= 0.5 && at < 0.7, `playhead at ${at}, wanted ~0.5`);
});

test('the old voice ending just before the seek does not end playback', async () => {
  const { engine, endedCount, first } = await engineAt(3.98);
  clickAt(engine, 1.0);
  // The previous voice ran out a moment before the seek replaced it.
  ipc.emit('stack://audio-ended', { generation: 1, editor: false, seq: seqOf(first) });
  assert.equal(endedCount(), 0, 'a stale end paused the transport');
  assert.equal(engine.isPlayingPath(PATH), true);
});

test('a superseded seek being refused does not stop the one that replaced it', async () => {
  const { engine } = await engineAt(1.0);
  clickAt(engine, 2.0);
  const older = last('audio_play');
  clickAt(engine, 3.0);
  const newer = last('audio_play');
  assert.notEqual(older, newer);
  newer.resolve(state({ positionSec: 3.0 }));
  older.reject('superseded by a newer transport command');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.isPlayingPath(PATH), true, 'the refusal stopped playback');
  const at = engine.getCurrentTime();
  assert.ok(at >= 3.0 && at < 3.2, `playhead at ${at}, wanted ~3.0`);
});

test('frames that caught up with the seek are followed again', async () => {
  const { engine } = await engineAt(3.0);
  clickAt(engine, 0.5);
  const seek = last('audio_play');
  frame(0.8, true, seqOf(seek));
  const at = engine.getCurrentTime();
  assert.ok(at >= 0.8 && at < 1.0, `playhead at ${at}, wanted ~0.8`);
});

test('paused stays paused when a frame from before the pause arrives', async () => {
  const { engine, first } = await engineAt(2.0);
  const at = engine.pause();
  frame(2.1, true, seqOf(first));
  assert.equal(engine.isActive(), false, 'a stale frame restarted the playhead');
  assert.ok(Math.abs(engine.getCurrentTime() - at) < 1e-9, 'paused playhead moved');
});

test('seeking while paused keeps playback paused and ignores stale frames', async () => {
  const { engine, times, first } = await engineAt(2.0);
  engine.pause();
  times.length = 0;
  engine.seek(1.25);
  const seekCall = last('audio_seek');
  assert.equal(seekCall.args.positionSec, 1.25);
  assert.equal(typeof seekCall.args.session, 'number');
  assert.ok(seekCall.args.seq > seqOf(first));
  assert.equal(engine.isActive(), false, 'seek unpaused playback');
  assert.equal(times.at(-1), 1.25, 'paused seek did not notify onTimeUpdate');
  // Stale playing frame from before the pause/seek arrives late.
  frame(2.2, true, seqOf(first));
  assert.equal(engine.isActive(), false, 'stale frame unpaused after paused seek');
  assert.ok(Math.abs(engine.getCurrentTime() - 1.25) < 1e-9, 'stale frame moved paused playhead');
});

test('switching tracks ignores late resolve or rejection from the previous track', async () => {
  const { engine } = await engineAt(1.0);
  let lastDuration = 0;
  engine.onDuration = (d) => {
    lastDuration = d;
  };
  const OTHER = '/library/other.wav';
  engine.playBuffer(PATH, 0.5);
  const older = last('audio_play');
  engine.playBuffer(OTHER, 0.2);
  const newer = last('audio_play');
  newer.resolve(state({ path: OTHER, durationSec: 8, positionSec: 0.2 }));
  older.resolve(state({ path: PATH, durationSec: 4, positionSec: 0.5 }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(engine.isPlayingPath(OTHER), true, 'current track was displaced');
  assert.equal(lastDuration, 8, 'stale track reply overwrote duration');
});

test('handing the output to the editor commands nothing and ignores the old voice', async () => {
  const { engine, times, endedCount, first } = await engineAt(2.0);
  const sent = ipc.calls.length;
  engine.handOff();
  // A stop sent here would silence the editor's voice as well.
  assert.equal(ipc.calls.length, sent, 'handing off sent a command');
  assert.equal(engine.isPlayingPath(PATH), false);
  times.length = 0;
  frame(2.1, true, seqOf(first));
  ipc.emit('stack://audio-ended', { generation: 1, editor: false, seq: seqOf(first) });
  assert.equal(engine.isActive(), false, 'a stale frame revived the voice');
  assert.deepEqual(times, [], 'a stale frame moved the playhead');
  assert.equal(endedCount(), 0, 'a stale end reached the transport');
});

test('an end event matching the current transport sequence still ends playback', async () => {
  const { engine, endedCount } = await engineAt(3.5);
  clickAt(engine, 1.0);
  const seek = last('audio_play');
  ipc.emit('stack://audio-ended', { generation: 2, editor: false, seq: seqOf(seek) });
  assert.equal(endedCount(), 1, 'current end event did not fire onEnded');
  assert.equal(engine.isActive(), false, 'engine stayed active after current end event');
});
