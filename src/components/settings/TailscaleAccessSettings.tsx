import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isTauri } from '../../lib/tauri-core';
import { settingsService } from '../../services/settingsService';
import { tailscaleAccessKey, useTailscaleAccess } from '../../hooks/useTailscaleAccess';
import { Button } from '../ui/Button';
import { Global, Refresh, Warning2 } from '../ui/icons';
import { QrUrlRow, openExternal } from './WebAccessLink';
import { SettingRow, Toggle } from './primitives';
import { t, tNode } from '../../i18n';
import type { Settings, TailscaleAccess, TailscaleActionResult } from '../../types';

const DOWNLOAD_URL = 'https://tailscale.com/download';

function Note({ tone = 'muted', children }: { tone?: 'muted' | 'warn'; children: React.ReactNode }) {
  if (tone === 'warn') {
    return (
      <div className="flex gap-2.5 rounded-lg border border-stack-fire/40 bg-stack-ember/30 px-3 py-2.5 text-xs text-gray-300">
        <Warning2 size={16} variant="Linear" color="currentColor" className="mt-px shrink-0 text-stack-fire" />
        <div>{children}</div>
      </div>
    );
  }
  return <p className="text-xs text-gray-500">{children}</p>;
}

function statusLine(ts: TailscaleAccess): string {
  if (!ts.detected && !ts.connected) return t('Tailscale was not found on this computer.');
  if (!ts.connected) {
    return t('Tailscale is {state}. Open the Tailscale app and sign in.', {
      state: ts.backendState ?? t('not connected'),
    });
  }
  const where = ts.dnsName ?? ts.ipv4 ?? t('this tailnet');
  return ts.deviceName
    ? t('Connected as {device} ({where}).', { device: ts.deviceName, where })
    : t('Connected ({where}).', { where });
}

/**
 * "Allow my Tailscale devices" — opt-in remote access over the user's own
 * tailnet. The toggle only arms token auth; the one machine change (Tailscale
 * Serve for private HTTPS) runs solely after the user confirms the exact
 * command. Funnel is never used.
 */
export function TailscaleAccessSettings({ settings, onChange }: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}) {
  const qc = useQueryClient();
  const active = isTauri && settings.webAccessEnabled && settings.webAccessTailscale;
  const { data: ts, isFetching, refetch } = useTailscaleAccess(active);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<TailscaleActionResult | null>(null);

  const action = useMutation({
    mutationFn: (kind: 'enable' | 'disable') =>
      kind === 'enable'
        ? settingsService.tailscaleServeEnable()
        : settingsService.tailscaleServeDisable(),
    onSuccess: (r) => setResult(r),
    onError: (e) => setResult({ ok: false, message: String(e), adminUrl: null }),
    onSettled: () => {
      setConfirming(false);
      qc.invalidateQueries({ queryKey: tailscaleAccessKey });
    },
  });

  if (!isTauri) {
    // Machine-level Tailscale changes belong to the person at the computer.
    return settings.webAccessTailscale ? (
      <div className="px-3 pt-3">
        <Note>{t('Tailscale access is on. Manage it from the Stack desktop app.')}</Note>
      </div>
    ) : null;
  }

  return (
    <>
      <SettingRow
        label={t('Allow my Tailscale devices')}
        description={t("Open Stack from your own phone or laptop anywhere, over your private tailnet. Always needs the access link; doesn't change Tailscale on its own.")}
      >
        <Toggle
          checked={settings.webAccessTailscale}
          disabled={!settings.webAccessEnabled}
          onChange={(v) => {
            setResult(null);
            setConfirming(false);
            onChange({ webAccessTailscale: v });
          }}
        />
      </SettingRow>

      {active && (
        <div className="space-y-2 px-3 pt-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-400">
              {ts ? statusLine(ts) : t('Checking Tailscale…')}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={isFetching}
              icon={<Refresh size={14} variant="Linear" color="currentColor" />}
              onClick={() => refetch()}
            >
              {t('Check again')}
            </Button>
          </div>

          {ts?.error && <Note>{t(ts.error) /* i18n-dynamic */}</Note>}

          {ts && !ts.detected && !ts.connected && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Global size={14} variant="Linear" color="currentColor" />}
              onClick={() => openExternal(DOWNLOAD_URL)}
            >
              {t('Get Tailscale')}
            </Button>
          )}

          {ts?.funnel && (
            <Note tone="warn">
              {tNode('Tailscale {funnel} is on for port 443 of this computer, which puts it on the public internet. Stack never turns Funnel on. Turn it off with {command}.', {
                funnel: <strong>Funnel</strong>,
                command: <code className="mono">tailscale funnel --https=443 off</code>, // i18n-ignore
              })}
            </Note>
          )}

          {ts?.connected && ts.serve === 'stack' && (
            <>
              {ts.httpsUrl && !ts.funnel && (
                <QrUrlRow
                  label={t('Phone over Tailscale (HTTPS)')}
                  url={ts.httpsUrl}
                  qrSvg={ts.httpsQrSvg}
                  hint={t('Scan with a phone signed in to the same tailnet. Only your tailnet can reach it.')}
                />
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={action.isPending}
                title={t('Runs: {command}', { command: 'tailscale serve --https=443 off' })}
                onClick={() => {
                  setResult(null);
                  action.mutate('disable');
                }}
              >
                {t('Stop HTTPS sharing')}
              </Button>
            </>
          )}

          {ts?.connected && ts.detected && ts.serve === 'off' && !confirming && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2.5">
              <p className="text-xs text-gray-300">
                {t('Private HTTPS link via Tailscale Serve (recommended for phones).')}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setResult(null);
                  setConfirming(true);
                }}
              >
                {t('Set up HTTPS…')}
              </Button>
            </div>
          )}

          {confirming && ts && (
            <div className="space-y-2 rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2.5 text-xs text-gray-300">
              <p>{t('Stack will run this on your computer:')}</p>
              <pre className="mono overflow-x-auto rounded bg-gray-900 px-2 py-1.5 text-gray-200">
                {ts.serveCommand}
              </pre>
              <ul className="list-disc space-y-0.5 pl-4 text-gray-400">
                <li>
                  {t('Shares Stack at {url} with your tailnet only — not Funnel, not the public internet.', {
                    url: `https://${ts.dnsName ?? '<device>.<tailnet>.ts.net'}`,
                  })}
                </li>
                <li>{t('The access token is still required for every request.')}</li>
                <li>{t('Stays on after Stack quits, until you press “Stop HTTPS sharing”.')}</li>
                {!ts.httpsAvailable && (
                  <li>{t('HTTPS certificates aren’t enabled for your tailnet yet — Tailscale will give you a link to turn them on.')}</li>
                )}
              </ul>
              <div className="flex justify-end gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                  {t('Cancel')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={action.isPending}
                  onClick={() => action.mutate('enable')}
                >
                  {action.isPending ? t('Running…') : t('Run command')}
                </Button>
              </div>
            </div>
          )}

          {ts?.connected && ts.serve === 'other' && (
            <Note>
              {t('Port 443 of this computer already serves something else in Tailscale, so Stack left it alone. Use the HTTP link below, or free 443 yourself.')}
            </Note>
          )}

          {ts?.connected && !ts.detected && (
            <Note>
              {t('The Tailscale command-line tool wasn’t found, so the HTTPS setup isn’t available. The HTTP link still works when “Allow other devices on this network” is on.')}
            </Note>
          )}

          {ts?.directUrl && (
            <QrUrlRow
              label={t('Over Tailscale (HTTP)')}
              url={ts.directUrl}
              qrSvg={ts.directQrSvg}
              hint={t('Encrypted by Tailscale end to end, but the browser sees plain HTTP. Prefer the HTTPS link if you have it.')}
            />
          )}

          {ts?.connected && !ts.directUrl && !ts.httpsUrl && (
            <Note>
              {t('No link yet: set up HTTPS above, or turn on “Allow other devices on this network” for a plain http:// tailnet link.')}
            </Note>
          )}

          {result && (
            <div className={`text-xs ${result.ok ? 'text-gray-400' : 'text-stack-fire'}`}>
              <p>{t(result.message) /* i18n-dynamic */}</p>
              {result.adminUrl && (
                <Button
                  className="mt-1.5"
                  variant="secondary"
                  size="sm"
                  icon={<Global size={14} variant="Linear" color="currentColor" />}
                  onClick={() => openExternal(result.adminUrl!)}
                >
                  {t('Open Tailscale admin')}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
