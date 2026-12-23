import { invoke } from '@tauri-apps/api/core';
import type {
  Settings,
  TailscaleAccess,
  TailscaleActionResult,
  WebAccessInfo,
} from '../types';

export const settingsService = {
  getSettings(): Promise<Settings> {
    return invoke('get_settings');
  },

  updateSettings(settings: Settings): Promise<Settings> {
    return invoke('update_settings', { settings });
  },

  /** Reachable browser URLs (token included) + live state of the HTTP server. */
  getWebAccessInfo(): Promise<WebAccessInfo> {
    return invoke('get_web_access_info');
  },

  /** Read-only Tailscale probe (desktop only). */
  getTailscaleAccess(): Promise<TailscaleAccess> {
    return invoke('get_tailscale_access');
  },

  /** Runs `tailscale serve` for Stack. Call only after explicit user consent. */
  tailscaleServeEnable(): Promise<TailscaleActionResult> {
    return invoke('tailscale_serve_enable');
  },

  /** Removes Stack's Tailscale Serve handler (leaves anything else alone). */
  tailscaleServeDisable(): Promise<TailscaleActionResult> {
    return invoke('tailscale_serve_disable');
  },

  /** Reads the real OS autostart state and syncs it into the persisted settings. */
  syncAutostart(): Promise<boolean> {
    return invoke('sync_autostart');
  },
};
