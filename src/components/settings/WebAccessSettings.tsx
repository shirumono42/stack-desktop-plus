import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useWebAccess, webAccessKey } from '../../hooks/useWebAccess';
import { tailscaleAccessKey } from '../../hooks/useTailscaleAccess';
import { Warning2 } from '../ui/icons';
import { QrUrlRow, UrlRow } from './WebAccessLink';
import { TailscaleAccessSettings } from './TailscaleAccessSettings';
import { SettingRow, SettingSection, Toggle } from './primitives';
import { t } from '../../i18n';
import type { Settings } from '../../types';

// In dev the bundled assets aren't on the server port (Tauri serves the UI from
// the Vite dev server), so point local access at Vite — it proxies /__ipc,
// /__media and /__events through to the embedded server.
const DEV_ORIGIN = 'http://localhost:1420';

export function WebAccessSettings({ settings, onChange }: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}) {
  const qc = useQueryClient();
  const { data: info } = useWebAccess();
  const [port, setPort] = useState(String(settings.webAccessPort));

  // The backend restarts the server in place, so re-read the URLs whenever the
  // settings that decide where it listens change.
  useEffect(() => {
    setPort(String(settings.webAccessPort));
    qc.invalidateQueries({ queryKey: webAccessKey });
    qc.invalidateQueries({ queryKey: tailscaleAccessKey });
  }, [
    settings.webAccessEnabled,
    settings.webAccessLan,
    settings.webAccessPort,
    settings.webAccessTailscale,
    qc,
  ]);

  const commitPort = () => {
    const n = Number(port);
    if (!Number.isInteger(n) || n < 1024 || n > 65535) {
      setPort(String(settings.webAccessPort));
      return;
    }
    if (n !== settings.webAccessPort) onChange({ webAccessPort: n });
  };

  const withToken = (base: string) =>
    info ? `${base}/?token=${encodeURIComponent(info.token)}` : base;
  const localUrl = import.meta.env.DEV
    ? withToken(DEV_ORIGIN)
    : info?.localUrl ?? `http://127.0.0.1:${settings.webAccessPort}/`;

  return (
    <SettingSection
      title={t('Web access')}
      description={t('Open your library in a browser while Stack is running.')}
    >
      <SettingRow
        label={t('Serve Stack in a browser')}
        description={t('Serve the app on this computer.')}
      >
        <Toggle
          checked={settings.webAccessEnabled}
          onChange={(v) => onChange({ webAccessEnabled: v })}
        />
      </SettingRow>

      <SettingRow
        label={t('Allow other devices on this network')}
        description={t('Let phones and other machines on this Wi-Fi reach it.')}
      >
        <Toggle
          checked={settings.webAccessLan}
          disabled={!settings.webAccessEnabled}
          onChange={(v) => onChange({ webAccessLan: v })}
        />
      </SettingRow>

      <SettingRow
        label={t('Port')}
      >
        <input
          type="number"
          min={1024}
          max={65535}
          value={port}
          disabled={!settings.webAccessEnabled}
          onChange={(e) => setPort(e.target.value)}
          onBlur={commitPort}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="mono h-8 w-24 rounded-md border border-gray-700 bg-gray-800 px-2.5 text-xs text-stack-white outline-none transition-colors hover:border-gray-600 focus:border-stack-fire disabled:opacity-40"
        />
      </SettingRow>

      {settings.webAccessLan && (
        <div className="mx-3 flex gap-2.5 rounded-lg border border-stack-fire/40 bg-stack-ember/30 px-3 py-2.5 text-xs text-gray-300">
          <Warning2 size={16} variant="Linear" color="currentColor" className="mt-px shrink-0 text-stack-fire" />
          <p>{t('Anyone with this link can browse and edit your library. Treat it like a password.')}</p>
        </div>
      )}

      {settings.webAccessEnabled && (
        <div className="space-y-2 px-3 pt-2">
          <UrlRow
            label={t('This computer')}
            url={localUrl}
          />
          {settings.webAccessLan && info?.lanUrl && (
            <QrUrlRow
              label={t('Other devices ({ip})', { ip: String(info.lanIp) })}
              url={info.lanUrl}
              qrSvg={info.lanQrSvg}
              hint={t('Scan with your phone camera.')}
            />
          )}
          {settings.webAccessLan && !info?.lanUrl && (
            <p className="text-xs text-gray-500">
              {t('No local network address found. Connect to Wi-Fi or Ethernet and reopen Settings.')}
            </p>
          )}
          {info && !info.running && (
            <p className="text-xs text-stack-fire">
              {t('Port {port} could not be opened — it is probably in use. Try another port.', { port: info.port })}
            </p>
          )}
        </div>
      )}

      <TailscaleAccessSettings settings={settings} onChange={onChange} />
    </SettingSection>
  );
}
