import { create } from 'zustand';
import { bridgeUrl, convertFileSrc, isTauri } from '../../lib/tauri-core';
import { isWebAudioQuality, resolveWebAudioQuality, type WebAudioQuality } from './webAudioPolicy';

const KEY = 'stack:webAudioQuality';

function initialQuality(): WebAudioQuality {
  if (isTauri || typeof window === 'undefined') return 'auto';
  const requested = new URLSearchParams(window.location.search).get('audio');
  if (isWebAudioQuality(requested)) {
    rememberQuality(requested);
    // A pairing link can set a preference once; later Settings changes win.
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('audio');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch {
      // Navigation history may be unavailable.
    }
    return requested;
  }
  try {
    const stored = window.localStorage.getItem(KEY);
    if (isWebAudioQuality(stored)) return stored;
  } catch {
    // Blocked storage: Auto remains usable.
  }
  return 'auto';
}

function rememberQuality(quality: WebAudioQuality): void {
  try {
    window.localStorage.setItem(KEY, quality);
  } catch {
    // Keep the preference for this tab if site data is blocked.
  }
}

export const useWebAudioQuality = create<{ quality: WebAudioQuality; setQuality: (quality: WebAudioQuality) => void }>((set) => ({
  quality: initialQuality(),
  setQuality: (quality) => {
    rememberQuality(quality);
    set({ quality });
  },
}));

export function webAudioUsesDataSaver(quality = useWebAudioQuality.getState().quality): boolean {
  if (isTauri || typeof window === 'undefined') return false;
  const navigator = window.navigator as Navigator & {
    connection?: { saveData?: boolean };
    userAgentData?: { mobile?: boolean };
  };
  const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad desktop UA
  return resolveWebAudioQuality(quality, {
    hostname: window.location.hostname,
    mobile,
    saveData: navigator.connection?.saveData === true,
  }) === 'data-saver';
}

export function sampleAudioUrl(path: string, saver = webAudioUsesDataSaver()): string {
  return saver
    ? bridgeUrl('/__media', { path, quality: 'data-saver' })
    : convertFileSrc(path);
}

export class WebAudioPreviewError extends Error {}

const inFlight = new Map<string, Promise<Blob>>();

/** Share compressed bytes between Web Audio and the HTML-audio fallback. */
export function fetchAudioPreview(url: string): Promise<Blob> {
  const pending = inFlight.get(url);
  if (pending) return pending;
  const job = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 401) {
          throw new WebAudioPreviewError('Web access expired. Reopen your Stack access link.');
        }
        // Only the media route's plain-text errors are meant to be shown to the user.
        const message = res.headers.get('content-type')?.startsWith('text/plain')
          ? await res.text()
          : '';
        throw new WebAudioPreviewError(message || 'Could not load the Data Saver audio preview.');
      }
      if (res.headers.get('content-type')?.split(';')[0] !== 'audio/mp4') {
        throw new WebAudioPreviewError('The Stack host did not return a Data Saver preview.');
      }
      return await res.blob();
    } catch (error) {
      if (error instanceof WebAudioPreviewError) throw error;
      throw new WebAudioPreviewError('Could not reach the Stack host for Data Saver audio.');
    }
  })().finally(() => inFlight.delete(url));
  inFlight.set(url, job);
  return job;
}
