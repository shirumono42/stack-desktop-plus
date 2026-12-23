import { readLanguagePreference, setLanguagePreference, t, type LanguagePreference } from '../../i18n';
import { SettingRow } from './primitives';

export function LanguageSetting() {
  return (
    <SettingRow
      // Bilingual on purpose: it has to be findable from the wrong language.
      label="Language / 言語" // i18n-ignore
      description={t('Language of the interface. Changing it reloads the window.')}
    >
      <select
        defaultValue={readLanguagePreference()}
        onChange={(e) => setLanguagePreference(e.target.value as LanguagePreference)}
        aria-label={t('Language')}
        className="h-8 min-w-[160px] rounded-md border border-gray-700 bg-gray-800 px-2.5 text-xs text-stack-white outline-none transition-colors hover:border-gray-600 focus:border-stack-fire"
      >
        <option value="system">{t('System default')}</option>
        <option value="en">English</option> {/* i18n-ignore */}
        <option value="ja">日本語</option>
      </select>
    </SettingRow>
  );
}
