//! Refuse to start when the app data directory cannot be written.
//!
//! On Windows a process can run at Low integrity: an exe inherits a
//! `Low Mandatory Level` label from the folder it sits in (sandboxes put one
//! on their workspace), and a Low process cannot write to `%APPDATA%`. The
//! app then "runs" with every log line failing, SQLite opened read-only and,
//! on a fresh profile, a window that closes before anyone sees it. A loud
//! dialog and a non-zero exit are better than any of that.

use std::path::Path;

/// Create `dir` if needed, then create, write and delete a probe file in it.
pub fn probe_writable(dir: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let probe = dir.join(format!(".stack-write-probe-{}", std::process::id()));
    let written = std::fs::write(&probe, b"probe");
    let removed = std::fs::remove_file(&probe);
    written?;
    removed
}

/// Bilingual explanation shown when the data directory is not writable.
pub fn failure_message(dir: &Path, err: &std::io::Error, low_integrity: bool) -> String {
    let mut msg = format!(
        "Stack がデータフォルダに書き込めないため起動できません。\n\
         {path}\n({err})\n\n\
         Stack cannot write to its data folder and will not start.\n\
         {path}\n({err})",
        path = dir.display(),
    );
    if low_integrity {
        msg.push_str(
            "\n\n\
             この exe は低い整合性レベル (Low integrity) で起動されています。\
             サンドボックスのラベルが付いたフォルダ内でビルド・コピーされた exe でよく起きます。\
             そのフォルダの外にあるビルド (scripts/build-local.ps1 で作成) を実行してください。\n\n\
             This exe was launched with Low integrity, typically because it was \
             built or copied inside a sandbox-labelled folder. Run a build located \
             outside that folder (see scripts/build-local.ps1).",
        );
    }
    msg
}

/// Show `message` in a blocking native error dialog, as far as the platform allows.
pub fn show_fatal_dialog(message: &str) {
    #[cfg(windows)]
    win::message_box("Stack", message);
    #[cfg(not(windows))]
    let _ = message;
}

/// Whether this process token runs below Medium integrity. Always false off Windows.
pub fn is_low_integrity() -> bool {
    #[cfg(windows)]
    {
        win::integrity_rid().map_or(false, |rid| rid < win::SECURITY_MANDATORY_MEDIUM_RID)
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;

    pub const SECURITY_MANDATORY_MEDIUM_RID: u32 = 0x2000;
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_INTEGRITY_LEVEL: u32 = 25;
    const MB_ICONERROR: u32 = 0x10;
    const MB_SETFOREGROUND: u32 = 0x1_0000;
    const MB_TOPMOST: u32 = 0x4_0000;

    #[repr(C)]
    struct SidAndAttributes {
        sid: *mut c_void,
        attributes: u32,
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(process: *mut c_void, access: u32, token: *mut *mut c_void) -> i32;
        fn GetTokenInformation(
            token: *mut c_void,
            class: u32,
            info: *mut c_void,
            len: u32,
            ret_len: *mut u32,
        ) -> i32;
        fn GetSidSubAuthorityCount(sid: *mut c_void) -> *mut u8;
        fn GetSidSubAuthority(sid: *mut c_void, index: u32) -> *mut u32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> *mut c_void;
        fn CloseHandle(handle: *mut c_void) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: *mut c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
    }

    /// The integrity level RID of the current process token.
    pub fn integrity_rid() -> Option<u32> {
        unsafe {
            let mut token = std::ptr::null_mut();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) == 0 {
                return None;
            }
            // u64 storage keeps the TOKEN_MANDATORY_LABEL pointer aligned.
            let mut buf = [0u64; 32];
            let mut len = 0u32;
            let ok = GetTokenInformation(
                token,
                TOKEN_INTEGRITY_LEVEL,
                buf.as_mut_ptr().cast(),
                std::mem::size_of_val(&buf) as u32,
                &mut len,
            );
            CloseHandle(token);
            if ok == 0 {
                return None;
            }
            let label = &*(buf.as_ptr() as *const SidAndAttributes);
            let count = *GetSidSubAuthorityCount(label.sid);
            if count == 0 {
                return None;
            }
            Some(*GetSidSubAuthority(label.sid, count as u32 - 1))
        }
    }

    pub fn message_box(caption: &str, text: &str) {
        let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let (text, caption) = (wide(text), wide(caption));
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                caption.as_ptr(),
                MB_ICONERROR | MB_SETFOREGROUND | MB_TOPMOST,
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn probe_creates_missing_dir_and_leaves_nothing_behind() {
        let dir = std::env::temp_dir().join(format!("stack-probe-{}", uuid::Uuid::new_v4()));
        let nested = dir.join("app.stack.desktop");
        probe_writable(&nested).unwrap();
        assert_eq!(std::fs::read_dir(&nested).unwrap().count(), 0);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn probe_fails_when_dir_cannot_exist() {
        let file = std::env::temp_dir().join(format!("stack-probe-{}", uuid::Uuid::new_v4()));
        std::fs::write(&file, b"").unwrap();
        assert!(probe_writable(&file.join("sub")).is_err());
        std::fs::remove_file(&file).unwrap();
    }

    #[test]
    fn message_mentions_build_script_only_for_low_integrity() {
        let err = std::io::Error::from(std::io::ErrorKind::PermissionDenied);
        let dir = Path::new("C:/data/app.stack.desktop");
        let low = failure_message(dir, &err, true);
        assert!(low.contains("app.stack.desktop") && low.contains("scripts/build-local.ps1"));
        assert!(!failure_message(dir, &err, false).contains("build-local.ps1"));
    }

    #[cfg(windows)]
    #[test]
    fn integrity_level_is_readable() {
        assert!(win::integrity_rid().is_some());
    }
}
