//! Tailscale remote access, for the desktop Settings page.
//!
//! Deliberately *not* exposed over the web bridge (`server/ipc.rs`): changing
//! this machine's Tailscale Serve config is a host-only decision, made by
//! someone sitting at the computer.

use tauri::State;

use crate::error::{Result, StackError};
use crate::models::{TailscaleAccess, TailscaleActionResult};
use crate::server::{tailscale, WebConfig};
use crate::state::AppState;

fn config(state: &State<'_, AppState>) -> WebConfig {
    WebConfig::from_settings(&state.settings.read())
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| StackError::Other(e.to_string()))
}

/// Read-only: is Tailscale installed/connected, and which links can we offer?
#[tauri::command]
pub async fn get_tailscale_access(state: State<'_, AppState>) -> Result<TailscaleAccess> {
    let cfg = config(&state);
    blocking(move || tailscale::access(cfg)).await
}

/// Runs `tailscale serve --bg --https=443 http://127.0.0.1:<port>`.
/// Only ever called after the user confirmed that exact command in Settings.
#[tauri::command]
pub async fn tailscale_serve_enable(state: State<'_, AppState>) -> Result<TailscaleActionResult> {
    let cfg = config(&state);
    blocking(move || tailscale::serve_enable(cfg)).await
}

/// Runs `tailscale serve --https=443 off`, only if 443 is serving Stack.
#[tauri::command]
pub async fn tailscale_serve_disable(state: State<'_, AppState>) -> Result<TailscaleActionResult> {
    let cfg = config(&state);
    blocking(move || tailscale::serve_disable(cfg)).await
}
