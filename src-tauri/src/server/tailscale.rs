//! Opt-in remote access through Tailscale.
//!
//! Stack never talks to the Tailscale control plane itself. Everything here
//! goes through the local `tailscale` CLI, and the rules are:
//!
//! * **Discovery is read-only.** `tailscale status --json` and
//!   `tailscale serve status --json` tell us whether Tailscale is installed and
//!   connected, this device's MagicDNS name, whether HTTPS certificates are
//!   available, and what (if anything) is already being served on port 443.
//! * **Machine changes need an explicit click.** The only mutating calls are
//!   [`serve_enable`] and [`serve_disable`], invoked from the desktop Settings
//!   page after the user has seen the exact command. They are not reachable
//!   over the web bridge.
//! * **Never Funnel.** Serve shares with devices on the user's own tailnet
//!   only. We never run `tailscale funnel`, and we report — loudly — if Funnel
//!   happens to be on for the port we would use.
//! * **Never clobber.** If port 443 is already serving something that is not
//!   Stack, we refuse to touch it, and we only turn off a config we recognise
//!   as ours.
//!
//! Tailscale Serve terminates TLS on the tailnet and proxies to
//! `http://127.0.0.1:<port>`, so Stack itself can stay bound to loopback. Those
//! proxied requests reach us *from* loopback, which is why the token guard is
//! armed whenever Tailscale access is on, and also for any request that
//! carries proxy headers (see `auth::is_forwarded`).

use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, UdpSocket};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;

use super::{auth, info, WebConfig};
use crate::models::{TailscaleAccess, TailscaleActionResult};

/// The HTTPS port Serve listens on for Stack.
pub const SERVE_HTTPS_PORT: u16 = 443;

/// Read-only CLI calls should be quick; a hung daemon must not hang Settings.
const STATUS_TIMEOUT: Duration = Duration::from_secs(5);
/// `tailscale serve` blocks (polling) when Serve/HTTPS still needs enabling
/// in the admin console. We give it a moment, then stop waiting and hand the
/// user the link it printed.
const SERVE_TIMEOUT: Duration = Duration::from_secs(10);

// ─── CLI discovery ───────────────────────────────────────────────────────────

fn exe_name() -> &'static str {
    if cfg!(windows) {
        "tailscale.exe"
    } else {
        "tailscale"
    }
}

/// Install locations that a GUI app (which may not inherit a login shell's
/// PATH, notably on macOS) would otherwise miss.
fn well_known_locations() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if cfg!(windows) {
        for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] {
            if let Some(dir) = std::env::var_os(var) {
                out.push(PathBuf::from(dir).join("Tailscale").join("tailscale.exe"));
            }
        }
        out.push(PathBuf::from(r"C:\Program Files\Tailscale\tailscale.exe"));
    } else if cfg!(target_os = "macos") {
        out.push(PathBuf::from("/Applications/Tailscale.app/Contents/MacOS/Tailscale"));
        out.push(PathBuf::from("/opt/homebrew/bin/tailscale"));
        out.push(PathBuf::from("/usr/local/bin/tailscale"));
    } else {
        out.push(PathBuf::from("/usr/bin/tailscale"));
        out.push(PathBuf::from("/usr/local/bin/tailscale"));
        out.push(PathBuf::from("/usr/sbin/tailscale"));
    }
    out
}

/// Locate the `tailscale` CLI: `$PATH` first, then well-known install paths.
pub fn find_cli() -> Option<PathBuf> {
    if let Some(path) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path) {
            let candidate = dir.join(exe_name());
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    well_known_locations().into_iter().find(|p| p.is_file())
}

// ─── Running the CLI ─────────────────────────────────────────────────────────

struct CliOutput {
    success: bool,
    timed_out: bool,
    stdout: String,
    stderr: String,
}

impl CliOutput {
    fn combined(&self) -> String {
        format!("{}\n{}", self.stdout, self.stderr)
    }
}

/// Run the CLI with a hard timeout. Output is drained on helper threads so a
/// chatty child can't deadlock on a full pipe; on timeout the child is killed
/// and whatever it printed so far is returned.
fn run(cli: &Path, args: &[&str], timeout: Duration) -> std::io::Result<CliOutput> {
    let mut cmd = Command::new(cli);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW: don't flash a console window from a GUI app.
        cmd.creation_flags(0x0800_0000);
    }
    let mut child = cmd.spawn()?;

    fn drain<R: Read + Send + 'static>(r: Option<R>) -> std::thread::JoinHandle<String> {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut r) = r {
                let _ = r.read_to_end(&mut buf);
            }
            String::from_utf8_lossy(&buf).into_owned()
        })
    }
    let out = drain(child.stdout.take());
    let err = drain(child.stderr.take());

    let deadline = Instant::now() + timeout;
    let (success, timed_out) = loop {
        match child.try_wait()? {
            Some(status) => break (status.success(), false),
            None if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                break (false, true);
            }
            None => std::thread::sleep(Duration::from_millis(50)),
        }
    };
    Ok(CliOutput {
        success,
        timed_out,
        stdout: out.join().unwrap_or_default(),
        stderr: err.join().unwrap_or_default(),
    })
}

// ─── Parsing (pure, unit-tested) ─────────────────────────────────────────────

/// What `tailscale status --json` tells us about this device.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct DeviceStatus {
    pub backend_state: Option<String>,
    pub connected: bool,
    pub host_name: Option<String>,
    /// MagicDNS name without the trailing dot, e.g. `studio.tail1234.ts.net`.
    pub dns_name: Option<String>,
    pub ipv4: Option<Ipv4Addr>,
    pub magic_dns: bool,
    /// HTTPS certificates are enabled for the tailnet and cover `dns_name`.
    pub https_available: bool,
}

fn trim_dot(s: &str) -> String {
    s.trim_end_matches('.').to_string()
}

pub fn parse_status(json: &str) -> Option<DeviceStatus> {
    let v: Value = serde_json::from_str(json).ok()?;
    let backend_state = v
        .get("BackendState")
        .and_then(Value::as_str)
        .map(str::to_string);
    let me = v.get("Self");
    let dns_name = me
        .and_then(|s| s.get("DNSName"))
        .and_then(Value::as_str)
        .map(trim_dot)
        .filter(|s| !s.is_empty());
    let host_name = me
        .and_then(|s| s.get("HostName"))
        .and_then(Value::as_str)
        .map(str::to_string)
        .filter(|s| !s.is_empty());
    let ipv4 = me
        .and_then(|s| s.get("TailscaleIPs"))
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .find_map(|s| s.parse::<Ipv4Addr>().ok());
    let magic_dns = v
        .get("CurrentTailnet")
        .and_then(|t| t.get("MagicDNSEnabled"))
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let https_available = match (&dns_name, v.get("CertDomains").and_then(Value::as_array)) {
        (Some(name), Some(domains)) => domains
            .iter()
            .filter_map(Value::as_str)
            .any(|d| trim_dot(d).eq_ignore_ascii_case(name)),
        _ => false,
    };
    Some(DeviceStatus {
        connected: backend_state.as_deref() == Some("Running"),
        backend_state,
        host_name,
        dns_name,
        ipv4,
        magic_dns,
        https_available,
    })
}

/// Who owns HTTPS port 443 in this device's Serve config.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ServeOwner {
    /// Nothing is served on 443.
    Off,
    /// 443 proxies `/` — and only `/` — to this Stack server.
    Stack,
    /// Something else is on 443; Stack must not touch it.
    Other,
    /// The config could not be read.
    Unknown,
}

impl ServeOwner {
    pub fn as_str(self) -> &'static str {
        match self {
            ServeOwner::Off => "off",
            ServeOwner::Stack => "stack",
            ServeOwner::Other => "other",
            ServeOwner::Unknown => "unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ServeState {
    pub owner: ServeOwner,
    /// Funnel (public internet) is enabled on the HTTPS port.
    pub funnel: bool,
}

/// The proxy target Stack asks Serve to forward to.
pub fn proxy_target(port: u16) -> String {
    format!("http://127.0.0.1:{port}")
}

fn is_our_target(proxy: &str, port: u16) -> bool {
    let p = proxy.trim().trim_end_matches('/');
    let p = p.strip_prefix("http://").unwrap_or(p);
    p == format!("127.0.0.1:{port}") || p == format!("localhost:{port}")
}

/// Interpret `tailscale serve status --json` for the HTTPS port.
pub fn parse_serve_status(json: &str, port: u16) -> ServeState {
    let trimmed = json.trim();
    // An empty config prints `{}` — or, on some versions, nothing at all.
    if trimmed.is_empty() {
        return ServeState { owner: ServeOwner::Off, funnel: false };
    }
    let Ok(v) = serde_json::from_str::<Value>(trimmed) else {
        return ServeState { owner: ServeOwner::Unknown, funnel: false };
    };
    let https = SERVE_HTTPS_PORT.to_string();
    let host_suffix = format!(":{https}");

    let funnel = v
        .get("AllowFunnel")
        .and_then(Value::as_object)
        .is_some_and(|m| {
            m.iter()
                .any(|(k, on)| k.ends_with(&host_suffix) && on.as_bool() == Some(true))
        });

    let on_tcp = v.get("TCP").and_then(|t| t.get(&https));
    let web = v.get("Web").and_then(Value::as_object).and_then(|m| {
        m.iter()
            .find(|(k, _)| k.ends_with(&host_suffix))
            .map(|(_, w)| w)
    });

    // Foreground `tailscale serve` sessions live under "Foreground"; any of
    // them on 443 is someone else's.
    let foreground_on_443 = v
        .get("Foreground")
        .and_then(Value::as_object)
        .is_some_and(|m| m.values().any(|cfg| cfg.get("TCP").and_then(|t| t.get(&https)).is_some()));

    let owner = match (on_tcp, web) {
        (None, None) if !foreground_on_443 => ServeOwner::Off,
        (Some(tcp), _) if tcp.get("TCPForward").is_some() => ServeOwner::Other,
        (_, Some(w)) if !foreground_on_443 => {
            let handlers = w.get("Handlers").and_then(Value::as_object);
            match handlers {
                Some(h) if h.len() == 1 => {
                    let ours = h
                        .get("/")
                        .and_then(|r| r.get("Proxy"))
                        .and_then(Value::as_str)
                        .is_some_and(|p| is_our_target(p, port));
                    if ours {
                        ServeOwner::Stack
                    } else {
                        ServeOwner::Other
                    }
                }
                _ => ServeOwner::Other,
            }
        }
        _ => ServeOwner::Other,
    };
    ServeState { owner, funnel }
}

/// First HTTPS link on the Tailscale admin host printed by the CLI, e.g.
/// the page that enables Serve or HTTPS for the tailnet.
pub fn extract_admin_url(text: &str) -> Option<String> {
    text.split_whitespace()
        .map(|w| w.trim_matches(|c: char| matches!(c, '"' | '\'' | '(' | ')' | '<' | '>' | ',' | '.')))
        .find(|w| {
            w.starts_with("https://login.tailscale.com/")
                || w.starts_with("https://admin.tailscale.com/")
        })
        .map(str::to_string)
}

/// CLI arguments that publish Stack on the tailnet (not the internet).
pub fn serve_enable_args(port: u16) -> Vec<String> {
    vec![
        "serve".into(),
        "--bg".into(),
        format!("--https={SERVE_HTTPS_PORT}"),
        proxy_target(port),
    ]
}

/// CLI arguments that remove the HTTPS handler again.
pub fn serve_disable_args() -> Vec<String> {
    vec!["serve".into(), format!("--https={SERVE_HTTPS_PORT}"), "off".into()]
}

/// The command as the user should read it in the consent prompt.
pub fn display_command(args: &[String]) -> String {
    format!("tailscale {}", args.join(" "))
}

/// `https://<dns>/?token=…` — Serve on 443 needs no port in the URL.
pub fn https_url(dns_name: &str, token: &str) -> String {
    format!("https://{}/?token={}", dns_name, token)
}

/// Tailscale's CGNAT range, 100.64.0.0/10.
pub fn is_tailscale_ipv4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    o[0] == 100 && (64..=127).contains(&o[1])
}

/// Tailscale IP without the CLI: route a (never-sent) UDP "connection" to the
/// Tailscale resolver, 100.100.100.100, and read which source address the OS
/// picked. Only meaningful when that address is in the tailnet range.
pub fn tailnet_ip_from_routing() -> Option<Ipv4Addr> {
    let sock = UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("100.100.100.100:53").ok()?;
    match sock.local_addr().ok()?.ip() {
        IpAddr::V4(v4) if is_tailscale_ipv4(v4) => Some(v4),
        _ => None,
    }
}

// ─── Public API used by the commands ─────────────────────────────────────────

/// Read-only snapshot of Tailscale for the Settings page. Blocking — call from
/// a blocking task.
pub fn access(cfg: WebConfig) -> TailscaleAccess {
    let token = auth::token().to_string();
    let enable_args = serve_enable_args(cfg.port);
    let mut out = TailscaleAccess {
        enabled: cfg.tailscale,
        detected: false,
        backend_state: None,
        connected: false,
        device_name: None,
        dns_name: None,
        ipv4: None,
        magic_dns: false,
        https_available: false,
        serve: ServeOwner::Unknown.as_str().into(),
        funnel: false,
        serve_command: display_command(&enable_args),
        https_url: None,
        https_qr_svg: None,
        direct_url: None,
        direct_qr_svg: None,
        error: None,
    };

    let device = match find_cli() {
        Some(cli) => {
            out.detected = true;
            match run(&cli, &["status", "--json"], STATUS_TIMEOUT) {
                Ok(o) => {
                    let parsed = parse_status(&o.stdout);
                    if parsed.is_none() {
                        out.error = Some(first_line(&o.combined())
                            .unwrap_or_else(|| "Could not read `tailscale status`.".into()));
                    }
                    parsed
                }
                Err(e) => {
                    out.error = Some(format!("Could not run the Tailscale CLI: {e}"));
                    None
                }
            }
            .map(|d| (cli, d))
        }
        None => None,
    };

    match device {
        Some((cli, d)) => {
            out.backend_state = d.backend_state.clone();
            out.connected = d.connected;
            out.device_name = d.host_name.clone();
            out.dns_name = d.dns_name.clone();
            out.ipv4 = d.ipv4.map(|ip| ip.to_string());
            out.magic_dns = d.magic_dns;
            out.https_available = d.https_available;
            if d.connected {
                if let Ok(o) = run(&cli, &["serve", "status", "--json"], STATUS_TIMEOUT) {
                    if o.success {
                        let s = parse_serve_status(&o.stdout, cfg.port);
                        out.serve = s.owner.as_str().into();
                        out.funnel = s.funnel;
                    }
                }
            }
        }
        None => {
            // No CLI (or it failed): we can still tell whether this machine is
            // on a tailnet, which is enough for a direct http:// link.
            if let Some(ip) = tailnet_ip_from_routing() {
                out.ipv4 = Some(ip.to_string());
                out.connected = true;
            }
        }
    }

    if !cfg.tailscale {
        // Discovery only; hand out no links until the user opts in.
        return out;
    }

    if out.serve == ServeOwner::Stack.as_str() && cfg.enabled && !out.funnel {
        if let Some(dns) = &out.dns_name {
            let url = https_url(dns, &token);
            out.https_qr_svg = info::qr_svg(&url);
            out.https_url = Some(url);
        }
    }

    // Plain-HTTP link over the tailnet. Only possible when the server is bound
    // beyond loopback (the LAN switch), since tailnet traffic arrives on the
    // Tailscale interface rather than 127.0.0.1.
    if cfg.enabled && cfg.lan && out.connected {
        let host = if out.magic_dns { out.dns_name.clone() } else { None }.or(out.ipv4.clone());
        if let Some(host) = host {
            let url = info::url(&host, cfg.port, &token);
            out.direct_qr_svg = info::qr_svg(&url);
            out.direct_url = Some(url);
        }
    }
    out
}

fn first_line(s: &str) -> Option<String> {
    s.lines().map(str::trim).find(|l| !l.is_empty()).map(str::to_string)
}

fn fail(message: impl Into<String>) -> TailscaleActionResult {
    TailscaleActionResult { ok: false, message: message.into(), admin_url: None }
}

/// Publish Stack to the user's tailnet over HTTPS with Tailscale Serve.
/// Refuses unless Tailscale access is on, the device is connected, and port
/// 443 is free or already Stack's. Blocking.
pub fn serve_enable(cfg: WebConfig) -> TailscaleActionResult {
    if !cfg.enabled || !cfg.tailscale {
        return fail("Turn on web access and Tailscale access first.");
    }
    if super::current() != Some((cfg, Some(cfg.port))) {
        return fail("Stack is not listening on this port. Check Web access and try again.");
    }
    let Some(cli) = find_cli() else {
        return fail("The Tailscale command-line tool was not found.");
    };
    let status = run(&cli, &["status", "--json"], STATUS_TIMEOUT)
        .ok()
        .and_then(|o| parse_status(&o.stdout));
    match status {
        Some(s) if s.connected => {}
        _ => return fail("Tailscale is not connected on this computer."),
    }
    let serve = run(&cli, &["serve", "status", "--json"], STATUS_TIMEOUT)
        .ok()
        .filter(|o| o.success)
        .map(|o| parse_serve_status(&o.stdout, cfg.port));
    if serve.is_some_and(|s| s.funnel) {
        return fail("Tailscale Funnel is on for port 443. Turn it off before sharing Stack.");
    }
    match serve.map(|s| s.owner) {
        Some(ServeOwner::Stack) => {
            return TailscaleActionResult {
                ok: true,
                message: "Already shared over HTTPS.".into(),
                admin_url: None,
            }
        }
        Some(ServeOwner::Other) => {
            return fail(
                "HTTPS port 443 on this device already serves something else. \
                 Stack left it unchanged.",
            )
        }
        Some(ServeOwner::Unknown) | None => {
            return fail("Could not read the current Tailscale Serve configuration.")
        }
        Some(ServeOwner::Off) => {}
    }

    let args = serve_enable_args(cfg.port);
    let argv: Vec<&str> = args.iter().map(String::as_str).collect();
    match run(&cli, &argv, SERVE_TIMEOUT) {
        Ok(o) if o.success => TailscaleActionResult {
            ok: true,
            message: "Stack is now shared with your tailnet over HTTPS.".into(),
            admin_url: None,
        },
        Ok(o) => {
            let text = o.combined();
            let admin_url = extract_admin_url(&text);
            let message = if admin_url.is_some() {
                "Tailscale needs Serve/HTTPS enabled for your tailnet first. \
                 Open the link, enable it, then try again."
                    .to_string()
            } else if o.timed_out {
                "Tailscale did not respond in time.".to_string()
            } else {
                first_line(&text).unwrap_or_else(|| "tailscale serve failed.".into())
            };
            TailscaleActionResult { ok: false, message, admin_url }
        }
        Err(e) => fail(format!("Could not run the Tailscale CLI: {e}")),
    }
}

/// Remove the HTTPS handler — but only if it is the one Stack created.
pub fn serve_disable(cfg: WebConfig) -> TailscaleActionResult {
    let Some(cli) = find_cli() else {
        return fail("The Tailscale command-line tool was not found.");
    };
    let owner = run(&cli, &["serve", "status", "--json"], STATUS_TIMEOUT)
        .ok()
        .filter(|o| o.success)
        .map(|o| parse_serve_status(&o.stdout, cfg.port).owner);
    match owner {
        Some(ServeOwner::Off) => {
            return TailscaleActionResult {
                ok: true,
                message: "HTTPS sharing is already off.".into(),
                admin_url: None,
            }
        }
        Some(ServeOwner::Stack) => {}
        _ => return fail("Port 443 is not serving Stack, so Stack left it unchanged."),
    }
    let args = serve_disable_args();
    let argv: Vec<&str> = args.iter().map(String::as_str).collect();
    match run(&cli, &argv, STATUS_TIMEOUT) {
        Ok(o) if o.success => TailscaleActionResult {
            ok: true,
            message: "Stopped sharing Stack over Tailscale HTTPS.".into(),
            admin_url: None,
        },
        Ok(o) => fail(first_line(&o.combined()).unwrap_or_else(|| "tailscale serve off failed.".into())),
        Err(e) => fail(format!("Could not run the Tailscale CLI: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STATUS: &str = r#"{
        "Version": "1.76.1",
        "BackendState": "Running",
        "Self": {
            "HostName": "studio",
            "DNSName": "studio.tail1234.ts.net.",
            "TailscaleIPs": ["fd7a:115c:a1e0::1", "100.101.102.103"],
            "Online": true
        },
        "CurrentTailnet": { "Name": "me@example.com", "MagicDNSSuffix": "tail1234.ts.net", "MagicDNSEnabled": true },
        "CertDomains": ["studio.tail1234.ts.net"]
    }"#;

    #[test]
    fn parses_a_connected_device() {
        let s = parse_status(STATUS).unwrap();
        assert!(s.connected);
        assert_eq!(s.host_name.as_deref(), Some("studio"));
        assert_eq!(s.dns_name.as_deref(), Some("studio.tail1234.ts.net"));
        assert_eq!(s.ipv4, Some(Ipv4Addr::new(100, 101, 102, 103)));
        assert!(s.magic_dns);
        assert!(s.https_available);
    }

    #[test]
    fn https_unavailable_without_cert_domains() {
        let json = STATUS.replace(r#""CertDomains": ["studio.tail1234.ts.net"]"#, r#""CertDomains": null"#);
        assert!(!parse_status(&json).unwrap().https_available);
    }

    #[test]
    fn stopped_backend_is_not_connected() {
        let s = parse_status(r#"{"BackendState":"NeedsLogin","Self":{"DNSName":""}}"#).unwrap();
        assert!(!s.connected);
        assert_eq!(s.backend_state.as_deref(), Some("NeedsLogin"));
        assert_eq!(s.dns_name, None);
        assert!(parse_status("not json").is_none());
    }

    #[test]
    fn empty_serve_config_is_off() {
        assert_eq!(parse_serve_status("{}", 9870).owner, ServeOwner::Off);
        assert_eq!(parse_serve_status("", 9870).owner, ServeOwner::Off);
        assert_eq!(parse_serve_status("garbage", 9870).owner, ServeOwner::Unknown);
    }

    #[test]
    fn recognises_its_own_serve_config() {
        let json = r#"{
            "TCP": {"443": {"HTTPS": true}},
            "Web": {"studio.tail1234.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:9870"}}}}
        }"#;
        let s = parse_serve_status(json, 9870);
        assert_eq!(s.owner, ServeOwner::Stack);
        assert!(!s.funnel);
        // Same handler, different Stack port: not ours to remove.
        assert_eq!(parse_serve_status(json, 9999).owner, ServeOwner::Other);
    }

    #[test]
    fn foreign_or_extra_handlers_are_left_alone() {
        let other = r#"{
            "TCP": {"443": {"HTTPS": true}},
            "Web": {"studio.tail1234.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:3000"}}}}
        }"#;
        assert_eq!(parse_serve_status(other, 9870).owner, ServeOwner::Other);

        let extra = r#"{
            "TCP": {"443": {"HTTPS": true}},
            "Web": {"studio.tail1234.ts.net:443": {"Handlers": {
                "/": {"Proxy": "http://127.0.0.1:9870"},
                "/grafana": {"Proxy": "http://127.0.0.1:3000"}
            }}}
        }"#;
        assert_eq!(parse_serve_status(extra, 9870).owner, ServeOwner::Other);

        let tcp = r#"{"TCP": {"443": {"TCPForward": "127.0.0.1:22"}}}"#;
        assert_eq!(parse_serve_status(tcp, 9870).owner, ServeOwner::Other);

        // A different HTTPS port in use does not block 443.
        let elsewhere = r#"{
            "TCP": {"8443": {"HTTPS": true}},
            "Web": {"studio.tail1234.ts.net:8443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:3000"}}}}
        }"#;
        assert_eq!(parse_serve_status(elsewhere, 9870).owner, ServeOwner::Off);
    }

    #[test]
    fn detects_funnel() {
        let json = r#"{
            "TCP": {"443": {"HTTPS": true}},
            "Web": {"studio.tail1234.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:9870"}}}},
            "AllowFunnel": {"studio.tail1234.ts.net:443": true}
        }"#;
        assert!(parse_serve_status(json, 9870).funnel);
    }

    #[test]
    fn serve_commands_are_tailnet_only() {
        let enable = display_command(&serve_enable_args(9870));
        assert_eq!(enable, "tailscale serve --bg --https=443 http://127.0.0.1:9870");
        assert!(!enable.contains("funnel"));
        assert_eq!(display_command(&serve_disable_args()), "tailscale serve --https=443 off");
    }

    #[test]
    fn extracts_the_enable_link() {
        let out = "Serve is not enabled on your tailnet.\nTo enable, visit:\n\n         https://login.tailscale.com/f/serve?node=nABC123\n";
        assert_eq!(
            extract_admin_url(out).as_deref(),
            Some("https://login.tailscale.com/f/serve?node=nABC123")
        );
        assert_eq!(extract_admin_url("permission denied"), None);
        assert_eq!(extract_admin_url("https://example.test/tailscale.com/setup"), None);
    }

    #[test]
    fn https_url_has_no_port() {
        assert_eq!(
            https_url("studio.tail1234.ts.net", "abc"),
            "https://studio.tail1234.ts.net/?token=abc"
        );
    }

    #[test]
    fn tailscale_access_arms_the_token_without_widening_the_bind() {
        let base = WebConfig { enabled: true, lan: false, port: 9870, tailscale: false };
        assert!(!base.token_required());
        let ts = WebConfig { tailscale: true, ..base };
        assert!(ts.token_required());
        // Serve proxies to loopback, so the bind stays on 127.0.0.1.
        assert!(ts.addr().ip().is_loopback());
        assert!(WebConfig { lan: true, ..base }.token_required());
    }

    #[test]
    fn tailnet_range() {
        assert!(is_tailscale_ipv4(Ipv4Addr::new(100, 64, 0, 1)));
        assert!(is_tailscale_ipv4(Ipv4Addr::new(100, 127, 255, 254)));
        assert!(!is_tailscale_ipv4(Ipv4Addr::new(100, 128, 0, 1)));
        assert!(!is_tailscale_ipv4(Ipv4Addr::new(192, 168, 1, 2)));
    }
}
