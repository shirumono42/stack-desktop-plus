import { isTauri } from '../../lib/tauri-core';
import { useWebAudioQuality, webAudioUsesDataSaver } from '../../services/audio/webAudio';
import { isWebAudioQuality } from '../../services/audio/webAudioPolicy';
import { SettingRow, SettingSection } from './primitives';
import { t } from '../../i18n';

export function WebAudioSettings() {
  const quality = useWebAudioQuality((s) => s.quality);
  const setQuality = useWebAudioQuality((s) => s.setQuality);
  if (isTauri) return null;
  const active = webAudioUsesDataSaver(quality) ? t('Data Saver') : t('Original');
  return (
    <SettingSection title={t('Web audio')} description={t('Audio previews in this browser only. Editing uses the original file.')}>
      <SettingRow
        label={t('Preview quality')}
        description={t('Auto uses Data Saver on mobile, Tailscale addresses, and browsers reporting Save-Data. Data Saver requires FFmpeg on the Stack host.')}
      >
        <select
          aria-label={t('Web audio preview quality')}
          value={quality}
          onChange={(event) => {
            const next = event.target.value;
            if (isWebAudioQuality(next)) setQuality(next);
          }}
          className="h-8 rounded-md border border-gray-700 bg-gray-800 px-2.5 text-xs text-stack-white focus:border-stack-fire"
        >
          <option value="auto">{t('Auto ({mode})', { mode: active })}</option>
          <option value="data-saver">{t('Data Saver')}</option>
          <option value="original">{t('Original')}</option>
        </select>
      </SettingRow>
    </SettingSection>
  );
}
