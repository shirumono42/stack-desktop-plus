use serde::{Deserialize, Serialize};

/// Everything the Settings UI needs to show — and hand out — browser access.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebAccessInfo {
    /// Serving is switched on in settings.
    pub enabled: bool,
    /// Bound to `0.0.0.0` (reachable from the local network) rather than loopback.
    pub lan: bool,
    /// Port the server is configured to listen on.
    pub port: u16,
    /// Port actually bound right now, when it differs (bind failure leaves `None`).
    pub bound_port: Option<u16>,
    /// A server is listening for the current configuration.
    pub running: bool,
    /// Access token. Required on every request while `lan` is on.
    pub token: String,
    /// Ready-to-open URL on this machine, token included.
    pub local_url: String,
    /// Same, on the machine's LAN address — `None` if no LAN address was found.
    pub lan_url: Option<String>,
    /// The detected LAN address, for display.
    pub lan_ip: Option<String>,
    /// Inline SVG QR code for `lan_url`, so a phone camera can open it
    /// without anyone typing a token by hand. `None` when there is no LAN URL.
    pub lan_qr_svg: Option<String>,
}

/// Tailscale discovery plus the links Stack can hand out over a tailnet.
///
/// Produced by a read-only probe of the local `tailscale` CLI; see
/// `server::tailscale`. Links are only filled in once the user has turned
/// Tailscale access on.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TailscaleAccess {
    /// The "Allow my Tailscale devices" setting.
    pub enabled: bool,
    /// The `tailscale` CLI was found on this machine.
    pub detected: bool,
    /// Raw backend state (`Running`, `NeedsLogin`, `Stopped`, …).
    pub backend_state: Option<String>,
    /// This machine is connected to a tailnet.
    pub connected: bool,
    pub device_name: Option<String>,
    /// MagicDNS name, e.g. `studio.tail1234.ts.net`.
    pub dns_name: Option<String>,
    /// Tailscale IPv4 address (100.64.0.0/10).
    pub ipv4: Option<String>,
    pub magic_dns: bool,
    /// HTTPS certificates are enabled for the tailnet.
    pub https_available: bool,
    /// Owner of HTTPS port 443 in Tailscale Serve: `off`, `stack`, `other`, `unknown`.
    pub serve: String,
    /// Funnel (public internet exposure) is on for port 443.
    pub funnel: bool,
    /// The exact command "Set up HTTPS" will run, for the consent prompt.
    pub serve_command: String,
    /// `https://<device>.<tailnet>.ts.net/?token=…` when Serve points at Stack.
    pub https_url: Option<String>,
    pub https_qr_svg: Option<String>,
    /// Plain `http://<tailnet host>:<port>/?token=…`, available only while the
    /// server is bound beyond loopback (LAN access on).
    pub direct_url: Option<String>,
    pub direct_qr_svg: Option<String>,
    /// Why discovery failed, when it did.
    pub error: Option<String>,
}

/// Outcome of a user-confirmed Tailscale Serve change.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TailscaleActionResult {
    pub ok: bool,
    pub message: String,
    /// Admin-console page Tailscale asked the user to visit (to enable Serve
    /// or HTTPS certificates for the tailnet), if any.
    pub admin_url: Option<String>,
}
