import { useTranslations } from '@/i18n';
import { EMAIL_LOCALES } from '@/lib/emailLocales';
import { useEditor } from './EditorContext';
import { characterGuidance } from './characterGuidance';

export function EmailSettings() {
  const t = useTranslations('emails');
  const { settings, setSettings, saving } = useEditor();
  const titleGuidance = characterGuidance(settings.title, 30, 50);
  const summaryGuidance = characterGuidance(settings.summary, 40, 100);
  const locales = EMAIL_LOCALES.map(entry => entry.code);
  if (settings.locale && !locales.includes(settings.locale)) locales.unshift(settings.locale);
  return (
    <section className="email-settings" aria-labelledby="email-settings-heading">
      <h2 id="email-settings-heading">{t('settings')}</h2>
      <label>
        {t('name')}
        <input
          disabled={saving}
          value={settings.name}
          onChange={event => setSettings({ ...settings, name: event.target.value })}
        />
        <span>{t('nameHint')}</span>
      </label>
      <div className="email-settings-field">
        <label htmlFor="email-title">{t('title')}</label>
        <input
          disabled={saving}
          id="email-title"
          aria-describedby="email-title-guidance"
          value={settings.title}
          onChange={event => setSettings({ ...settings, title: event.target.value })}
        />
        <div id="email-title-guidance" className="email-guidance">
          <div className="email-guidance-line">
            <span>{t('characterCount', { count: titleGuidance.count })}</span>
            <span>{t('titleTarget')}</span>
          </div>
          {titleGuidance.warning && (
            <span className="email-guidance-warning">{t(`warning.${titleGuidance.warning}`)}</span>
          )}
        </div>
      </div>
      <div className="email-settings-field">
        <label htmlFor="email-summary">{t('summary')}</label>
        <textarea
          disabled={saving}
          id="email-summary"
          aria-describedby="email-summary-guidance"
          value={settings.summary}
          onChange={event => setSettings({ ...settings, summary: event.target.value })}
        />
        <div id="email-summary-guidance" className="email-guidance">
          <div className="email-guidance-line">
            <span>{t('characterCount', { count: summaryGuidance.count })}</span>
            <span>{t('summaryTarget')}</span>
          </div>
          {summaryGuidance.warning && (
            <span className="email-guidance-warning">
              {t(`warning.${summaryGuidance.warning}`)}
            </span>
          )}
        </div>
      </div>
      <label>
        {t('summaryImage')}
        <input
          disabled={saving}
          type="url"
          value={settings.summaryImage}
          onChange={event => setSettings({ ...settings, summaryImage: event.target.value })}
        />
      </label>
      <label>
        {t('locale')}
        <select
          disabled={saving}
          value={settings.locale}
          onChange={event => setSettings({ ...settings, locale: event.target.value })}
        >
          <option value="">{t('noLocale')}</option>
          {locales.map(locale => (
            <option key={locale} value={locale}>
              {languageName(locale)}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

function languageName(locale: string): string {
  try {
    return (
      new Intl.DisplayNames(locale, { type: 'language', languageDisplay: 'standard' }).of(locale) ??
      locale
    );
  } catch (error) {
    if (error instanceof RangeError) return locale;
    throw error;
  }
}
