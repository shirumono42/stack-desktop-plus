//! On-demand AAC previews for the web player. The desktop engine and original
//! media never go through this cache.

use std::collections::HashMap;
use std::fs::{self, FileTimes, OpenOptions};
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Weak};
use std::time::{Duration, Instant, SystemTime};

use once_cell::sync::Lazy;
use parking_lot::Mutex;
use tokio::sync::watch;
use xxhash_rust::xxh3::Xxh3;

const PROFILE: &[u8] = b"aac-lc-m4a-64k-44100-stereo-v1";
const MAX_CACHE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_CACHE_FILES: usize = 2048;
const MAX_PREVIEW_BYTES: u64 = 32 * 1024 * 1024;
const MAX_JOBS: usize = 2;
const TIMEOUT: Duration = Duration::from_secs(90);
const STALE_PART: Duration = Duration::from_secs(10 * 60);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum PreviewError {
    NotFound,
    Unsupported,
    MissingEncoder,
    Busy,
    SourceChanged,
    EncodeFailed,
    CacheUnavailable,
}

impl From<io::Error> for PreviewError {
    fn from(error: io::Error) -> Self {
        tracing::warn!(%error, "web audio preview cache I/O failed");
        Self::CacheUnavailable
    }
}

type Preview = Arc<PathBuf>;
type Outcome = Result<Preview, PreviewError>;
type Job = watch::Receiver<Option<Outcome>>;

#[derive(Default)]
struct Cache {
    jobs: HashMap<PathBuf, Job>,
    // Keep a path from being evicted between resolving it and ServeFile
    // opening it. A weak lease does not keep old previews pinned on disk.
    leases: HashMap<PathBuf, Weak<PathBuf>>,
}

static CACHE: Lazy<Mutex<Cache>> = Lazy::new(|| Mutex::new(Cache::default()));

pub(super) async fn get(root: PathBuf, input: PathBuf) -> Outcome {
    get_with_encoder(root, input, encode).await
}

async fn get_with_encoder(
    root: PathBuf,
    input: PathBuf,
    encoder: impl FnOnce(&Path, &Path) -> Result<(), PreviewError> + Send + 'static,
) -> Outcome {
    // The blocking task schedules the worker itself. An HTTP client going away
    // while this is running must not cancel the encode that other clients need.
    let start = tokio::task::spawn_blocking(move || start(&root, &input, encoder))
        .await
        .map_err(|_| PreviewError::CacheUnavailable)??;
    match start {
        Start::Ready(file) => Ok(file),
        Start::Pending(mut job) => job
            .wait_for(Option::is_some)
            .await
            .map_err(|_| PreviewError::CacheUnavailable)?
            .clone()
            .ok_or(PreviewError::CacheUnavailable)?,
    }
}

enum Start {
    Ready(Preview),
    Pending(Job),
}

fn start(
    root: &Path,
    input: &Path,
    encoder: impl FnOnce(&Path, &Path) -> Result<(), PreviewError> + Send + 'static,
) -> Result<Start, PreviewError> {
    let source = fs::canonicalize(input).map_err(source_error)?;
    let filename = cache_name(&source)?;
    let dest = root.join(filename);
    let mut cache = CACHE.lock();
    cache.leases.retain(|_, lease| lease.strong_count() > 0);
    if let Ok(metadata) = fs::symlink_metadata(&dest) {
        if metadata.is_file() && metadata.len() > 0 && metadata.len() <= MAX_PREVIEW_BYTES {
            // Persist recency, so eviction after a restart is still LRU.
            if let Ok(file) = OpenOptions::new().write(true).open(&dest) {
                let _ = file.set_times(FileTimes::new().set_accessed(SystemTime::now()));
            }
            return Ok(Start::Ready(cache.lease(dest)));
        }
    }
    if let Some(job) = cache.jobs.get(&dest) {
        return Ok(Start::Pending(job.clone()));
    }
    if cache.jobs.len() >= MAX_JOBS {
        return Err(PreviewError::Busy);
    }

    let (sender, receiver) = watch::channel(None);
    cache.jobs.insert(dest.clone(), receiver.clone());
    tokio::task::spawn_blocking(move || {
        let result = generate(&source, &dest, encoder);
        let mut cache = CACHE.lock();
        let _ = sender.send(Some(result));
        cache.jobs.remove(&dest);
    });
    Ok(Start::Pending(receiver))
}

impl Cache {
    fn lease(&mut self, path: PathBuf) -> Preview {
        if let Some(file) = self.leases.get(&path).and_then(Weak::upgrade) {
            return file;
        }
        let file = Arc::new(path.clone());
        self.leases.insert(path, Arc::downgrade(&file));
        file
    }
}

fn source_error(error: io::Error) -> PreviewError {
    if error.kind() == io::ErrorKind::NotFound {
        PreviewError::NotFound
    } else {
        error.into()
    }
}

fn cache_name(source: &Path) -> Result<String, PreviewError> {
    let metadata = fs::metadata(source).map_err(source_error)?;
    if !metadata.is_file() {
        return Err(PreviewError::NotFound);
    }
    if !matches!(
        source
            .extension()
            .and_then(|ext| ext.to_str())
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("wav" | "aif" | "aiff" | "mp3" | "flac" | "ogg" | "m4a" | "aac")
    ) {
        return Err(PreviewError::Unsupported);
    }
    let mut hash = Xxh3::new();
    hash.update(PROFILE);
    hash.update(source.as_os_str().as_encoded_bytes());
    hash.update(&metadata.len().to_le_bytes());
    hash_time(&mut hash, metadata.modified()?);
    if let Ok(created) = metadata.created() {
        hash_time(&mut hash, created);
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        hash.update(&metadata.ino().to_le_bytes());
        hash.update(&metadata.ctime().to_le_bytes());
        hash.update(&metadata.ctime_nsec().to_le_bytes());
    }
    Ok(format!("{:032x}.m4a", hash.digest128()))
}

fn hash_time(hash: &mut Xxh3, time: SystemTime) {
    let nanos = match time.duration_since(SystemTime::UNIX_EPOCH) {
        Ok(d) => d.as_nanos() as i128,
        Err(e) => -(e.duration().as_nanos() as i128),
    };
    hash.update(&nanos.to_le_bytes());
}

fn generate(
    source: &Path,
    dest: &Path,
    encode: impl FnOnce(&Path, &Path) -> Result<(), PreviewError>,
) -> Outcome {
    let root = dest.parent().ok_or(PreviewError::CacheUnavailable)?;
    fs::create_dir_all(root)?;
    let part = TempFile(root.join(format!(".part-{}", uuid::Uuid::new_v4().simple())));
    encode(source, &part.0)?;
    let bytes = fs::metadata(&part.0)?.len();
    if bytes == 0 || bytes > MAX_PREVIEW_BYTES {
        return Err(PreviewError::EncodeFailed);
    }
    // Never publish bytes encoded while the source was replaced or modified.
    if dest.file_name().and_then(|name| name.to_str()) != Some(&cache_name(source)?) {
        return Err(PreviewError::SourceChanged);
    }
    let mut cache = CACHE.lock();
    make_room(
        root,
        dest,
        bytes,
        MAX_CACHE_BYTES,
        MAX_CACHE_FILES,
        |path| {
            cache
                .leases
                .get(path)
                .is_some_and(|lease| lease.strong_count() > 0)
        },
    )?;
    fs::rename(&part.0, dest)?;
    Ok(cache.lease(dest.to_path_buf()))
}

struct TempFile(PathBuf);

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

fn make_room(
    root: &Path,
    dest: &Path,
    incoming: u64,
    max_bytes: u64,
    max_files: usize,
    leased: impl Fn(&Path) -> bool,
) -> Result<(), PreviewError> {
    let mut entries = Vec::new();
    let mut bytes = incoming;
    let now = SystemTime::now();
    for entry in fs::read_dir(root)? {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_str().unwrap_or("");
        let is_part = name.starts_with(".part-");
        let is_preview = name
            .strip_suffix(".m4a")
            .is_some_and(|stem| stem.len() == 32 && stem.bytes().all(|b| b.is_ascii_hexdigit()));
        if !is_part && !is_preview {
            continue;
        }
        let metadata = match entry.metadata() {
            Ok(metadata) if metadata.is_file() => metadata,
            Ok(_) => continue,
            // Another encoder may already have cleaned up its own partial.
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(error) => return Err(error.into()),
        };
        let modified = metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        if is_part
            && now
                .duration_since(modified)
                .is_ok_and(|age| age > STALE_PART)
        {
            let _ = fs::remove_file(entry.path());
        }
        if is_preview && entry.path() != dest {
            bytes = bytes.saturating_add(metadata.len());
            entries.push((
                metadata.accessed().unwrap_or(modified),
                metadata.len(),
                entry.path(),
            ));
        }
    }
    let mut files = entries.len() + 1;
    entries.sort_unstable();
    for (_, size, path) in entries {
        if bytes <= max_bytes && files <= max_files {
            break;
        }
        if leased(&path) {
            continue;
        }
        match fs::remove_file(&path) {
            Ok(()) => {}
            Err(err) if err.kind() == io::ErrorKind::NotFound => {}
            // A Windows reader without FILE_SHARE_DELETE may still hold it.
            Err(_) => continue,
        }
        bytes -= size;
        files -= 1;
    }
    if bytes > max_bytes || files > max_files {
        return Err(PreviewError::Busy);
    }
    Ok(())
}

fn encode(source: &Path, output: &Path) -> Result<(), PreviewError> {
    let mut executable_names = vec![PathBuf::from("ffmpeg")];
    // GUI apps launched by Finder do not usually inherit the shell's PATH.
    if cfg!(target_os = "macos") {
        executable_names.extend(
            [
                "/opt/homebrew/bin/ffmpeg",
                "/usr/local/bin/ffmpeg",
                "/opt/local/bin/ffmpeg",
            ]
            .map(PathBuf::from),
        );
    }
    #[cfg(windows)]
    executable_names.extend(windows_ffmpeg_candidates());
    for exe in executable_names {
        let mut cmd = Command::new(exe);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        let child = cmd
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .args([
                "-nostdin",
                "-hide_banner",
                "-loglevel",
                "error",
                "-xerror",
                "-n",
            ])
            // Local audio containers only — no playlists or network fetches.
            .args([
                "-protocol_whitelist",
                "file",
                "-format_whitelist",
                "wav,aiff,mp3,flac,ogg,mov,aac",
                "-i",
            ])
            .arg(source)
            .args([
                "-map",
                "0:a:0",
                "-map_metadata",
                "-1",
                "-map_chapters",
                "-1",
            ])
            .args([
                "-c:a",
                "aac",
                "-profile:a",
                "aac_low",
                "-b:a",
                "64k",
                "-ac",
                "2",
                "-ar",
                "44100",
            ])
            .args(["-movflags", "+faststart", "-f", "ipod", "-fs"])
            // Emergency FFmpeg disk cap. We reject files above half this size
            // rather than treating the intentionally truncated output as valid.
            .arg((2 * MAX_PREVIEW_BYTES).to_string())
            .arg(output)
            .spawn();
        let mut child = match child {
            Ok(child) => child,
            Err(err) if err.kind() == io::ErrorKind::NotFound => continue,
            Err(err) => {
                tracing::warn!(%err, "could not launch FFmpeg for web audio preview");
                return Err(PreviewError::EncodeFailed);
            }
        };
        let started = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(status)) if status.success() => return Ok(()),
                Ok(Some(status)) => {
                    tracing::warn!(%status, "FFmpeg web audio preview failed");
                    return Err(PreviewError::EncodeFailed);
                }
                Ok(None) if started.elapsed() < TIMEOUT => {
                    std::thread::sleep(Duration::from_millis(25));
                    continue;
                }
                _ => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(PreviewError::EncodeFailed);
                }
            }
        }
    }
    Err(PreviewError::MissingEncoder)
}

/// FFmpeg locations Explorer's PATH can miss: an app started from Explorer
/// keeps the environment Explorer had at sign-in, and a long user PATH
/// (WinGet appends one entry per package) can be cut short. Read the
/// current PATH from the registry instead, plus WinGet's links folder.
#[cfg(windows)]
fn windows_ffmpeg_candidates() -> Vec<PathBuf> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let mut dirs = Vec::new();
    for (root, key) in [
        (HKEY_CURRENT_USER, "Environment"),
        (
            HKEY_LOCAL_MACHINE,
            r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
        ),
    ] {
        let path: Option<String> = RegKey::predef(root)
            .open_subkey(key)
            .and_then(|k| k.get_value("Path"))
            .ok();
        if let Some(path) = path {
            dirs.extend(path.split(';').map(expand_env).map(PathBuf::from));
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        dirs.push(Path::new(&local).join(r"Microsoft\WinGet\Links"));
    }
    let mut found: Vec<PathBuf> = Vec::new();
    for dir in dirs {
        let exe = dir.join("ffmpeg.exe");
        if exe.is_file() && !found.contains(&exe) {
            found.push(exe);
        }
    }
    found
}

/// Expand `%NAME%` references the way REG_EXPAND_SZ PATH entries use them.
#[cfg(windows)]
fn expand_env(entry: &str) -> String {
    let mut out = String::new();
    let mut rest = entry.trim();
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) => {
                let name = &after[..end];
                match std::env::var(name) {
                    Ok(value) => out.push_str(&value),
                    Err(_) => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            None => {
                out.push_str(&rest[start..]);
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static COMPRESS_TEST: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

    pub(in crate::server) struct TestDir(PathBuf);

    impl TestDir {
        pub(in crate::server) fn new() -> Self {
            let path =
                std::env::temp_dir().join(format!("stack-audio-test-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        pub(in crate::server) fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    pub(in crate::server) fn seed(root: &Path, source: &Path, content: &[u8]) -> PathBuf {
        fs::create_dir_all(root).unwrap();
        let dest = root.join(cache_name(&fs::canonicalize(source).unwrap()).unwrap());
        fs::write(&dest, content).unwrap();
        dest
    }

    #[tokio::test]
    async fn concurrent_requests_share_work_and_disk_hit_and_rewrite_invalidates_it() {
        let _guard = COMPRESS_TEST.lock().await;
        let dir = TestDir::new();
        let source = dir.path().join("-o ミックス & final.WAV");
        fs::write(&source, "source").unwrap();
        let root = dir.path().join("preview");
        let count = Arc::new(AtomicUsize::new(0));
        let encoder = || {
            let count = count.clone();
            move |_: &Path, out: &Path| {
                count.fetch_add(1, Ordering::Relaxed);
                std::thread::sleep(Duration::from_millis(25));
                fs::write(out, "encoded")?;
                Ok(())
            }
        };
        let (a, b) = tokio::join!(
            get_with_encoder(root.clone(), source.clone(), encoder()),
            get_with_encoder(root.clone(), source.clone(), encoder())
        );
        let a = a.unwrap();
        assert_eq!(a, b.unwrap());
        drop(a);
        let on_disk = get_with_encoder(root.clone(), source.clone(), encoder())
            .await
            .unwrap();
        assert_eq!(count.load(Ordering::Relaxed), 1);
        fs::write(&source, "longer source after editing").unwrap();
        let changed = get_with_encoder(root, source, encoder()).await.unwrap();
        assert_ne!(on_disk, changed);
        assert_eq!(count.load(Ordering::Relaxed), 2);
    }

    #[tokio::test]
    async fn failed_encoder_leaves_no_artifact_and_can_be_retried() {
        let _guard = COMPRESS_TEST.lock().await;
        let dir = TestDir::new();
        let source = dir.path().join("source.wav");
        fs::write(&source, "original").unwrap();
        let root = dir.path().join("preview");
        assert_eq!(
            get_with_encoder(root.clone(), source.clone(), |_, part| {
                fs::write(part, "partial")?;
                Err(PreviewError::MissingEncoder)
            })
            .await
            .unwrap_err(),
            PreviewError::MissingEncoder
        );
        assert_eq!(fs::read_dir(&root).unwrap().count(), 0);
        assert!(get_with_encoder(root, source, |_, part| {
            fs::write(part, "retry")?;
            Ok(())
        })
        .await
        .is_ok());
    }

    #[tokio::test]
    async fn rejects_output_if_source_changes_mid_encode() {
        let _guard = COMPRESS_TEST.lock().await;
        let dir = TestDir::new();
        let source = dir.path().join("source.wav");
        fs::write(&source, "original").unwrap();
        let root = dir.path().join("preview");
        let result = get_with_encoder(root.clone(), source, |input, part| {
            fs::write(part, "would be stale")?;
            fs::write(input, "a different source")?;
            Ok(())
        })
        .await;
        assert_eq!(result.unwrap_err(), PreviewError::SourceChanged);
        assert_eq!(fs::read_dir(root).unwrap().count(), 0);
    }

    #[test]
    fn eviction_honors_bytes_count_recency_and_active_lease() {
        let dir = TestDir::new();
        let root = dir.path();
        let [old, leased, fresh, target] = [1, 2, 3, 4].map(|i| root.join(format!("{i:032x}.m4a")));
        for (i, path) in [&old, &leased, &fresh].into_iter().enumerate() {
            fs::write(path, [0; 5]).unwrap();
            let time = SystemTime::now() - Duration::from_secs(60 * (3 - i as u64));
            OpenOptions::new()
                .write(true)
                .open(path)
                .unwrap()
                .set_times(FileTimes::new().set_accessed(time))
                .unwrap();
        }
        let unrelated = root.join("keep.txt");
        fs::write(&unrelated, [0; 32]).unwrap();
        make_room(root, &target, 2, 12, 3, |path| path == leased).unwrap();
        assert!(!old.exists());
        assert!(leased.exists() && fresh.exists() && unrelated.exists());
        make_room(root, &target, 2, 100, 2, |path| path == leased).unwrap();
        assert!(leased.exists());
        assert!(!fresh.exists());
        assert_eq!(
            make_room(root, &target, 2, 5, 2, |path| path == leased),
            Err(PreviewError::Busy)
        );
    }

    #[cfg(windows)]
    #[test]
    fn expand_env_keeps_unknown_names_and_expands_known_ones() {
        let local = std::env::var("LOCALAPPDATA").unwrap();
        assert_eq!(
            expand_env(r"%LOCALAPPDATA%\Microsoft\WinGet\Links"),
            format!(r"{local}\Microsoft\WinGet\Links")
        );
        assert_eq!(expand_env(r"%NO_SUCH_STACK_VAR%\bin"), r"%NO_SUCH_STACK_VAR%\bin");
        assert_eq!(expand_env(r"C:\100%"), r"C:\100%");
    }

    #[test]
    #[ignore = "requires FFmpeg installed on the host"]
    fn real_ffmpeg_produces_smaller_faststart_m4a_for_unicode_path() {
        let dir = TestDir::new();
        let input = dir.path().join("-o 音 & sample.wav");
        let output = dir.path().join(".preview");
        let mut writer = hound::WavWriter::create(
            &input,
            hound::WavSpec {
                channels: 2,
                sample_rate: 44_100,
                bits_per_sample: 16,
                sample_format: hound::SampleFormat::Int,
            },
        )
        .unwrap();
        for i in 0..44_100 {
            let sample =
                (12000.0 * (i as f64 * 440.0 * std::f64::consts::TAU / 44_100.0).sin()) as i16;
            writer.write_sample(sample).unwrap();
            writer.write_sample(sample).unwrap();
        }
        writer.finalize().unwrap();
        encode(&fs::canonicalize(&input).unwrap(), &output).unwrap();
        let data = fs::read(&output).unwrap();
        assert_eq!(&data[4..8], b"ftyp");
        let atom = |fourcc: &[u8]| data.windows(4).position(|w| w == fourcc).unwrap();
        assert!(atom(b"moov") < atom(b"mdat"));
        assert!(data.len() < fs::metadata(input).unwrap().len() as usize / 5);
    }
}
