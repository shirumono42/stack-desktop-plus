export type WebAudioQuality = 'auto' | 'data-saver' | 'original';

export function isWebAudioQuality(value: unknown): value is WebAudioQuality {
  return value === 'auto' || value === 'data-saver' || value === 'original';
}

function isTailscaleHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host.endsWith('.ts.net') || /^\[?fd7a:115c:a1e0:/.test(host)) return true;
  const ipv4 = /^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  return ipv4 != null && Number(ipv4[1]) >= 64 && Number(ipv4[1]) <= 127;
}

export function resolveWebAudioQuality(
  quality: WebAudioQuality,
  { hostname, mobile, saveData }: { hostname: string; mobile: boolean; saveData: boolean },
): Exclude<WebAudioQuality, 'auto'> {
  if (quality !== 'auto') return quality;
  return mobile || saveData || isTailscaleHost(hostname) ? 'data-saver' : 'original';
}
