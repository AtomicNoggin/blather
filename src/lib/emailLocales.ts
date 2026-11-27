// Email content languages are independent of the application's UI translations.
export const EMAIL_LOCALES: { code: string; direction: 'ltr' | 'rtl' }[] = [
  { code: 'en', direction: 'ltr' },
  { code: 'en-US', direction: 'ltr' },
  { code: 'en-GB', direction: 'ltr' },
  { code: 'en-CA', direction: 'ltr' },
  { code: 'en-AU', direction: 'ltr' },
  { code: 'en-NZ', direction: 'ltr' },
  { code: 'es', direction: 'ltr' },
  { code: 'es-ES', direction: 'ltr' },
  { code: 'es-MX', direction: 'ltr' },
  { code: 'es-AR', direction: 'ltr' },
  { code: 'es-CO', direction: 'ltr' },
  { code: 'es-US', direction: 'ltr' },
  { code: 'fr', direction: 'ltr' },
  { code: 'fr-FR', direction: 'ltr' },
  { code: 'fr-CA', direction: 'ltr' },
  { code: 'fr-BE', direction: 'ltr' },
  { code: 'fr-CH', direction: 'ltr' },
  { code: 'pt', direction: 'ltr' },
  { code: 'pt-PT', direction: 'ltr' },
  { code: 'pt-BR', direction: 'ltr' },
  { code: 'de', direction: 'ltr' },
  { code: 'it', direction: 'ltr' },
  { code: 'id', direction: 'ltr' },
  { code: 'tr', direction: 'ltr' },
  { code: 'vi', direction: 'ltr' },
  { code: 'pl', direction: 'ltr' },
];

export function emailDirection(locale: string): 'ltr' | 'rtl' | undefined {
  const parsed = new Intl.Locale(locale);
  const info = parsed as Intl.Locale & {
    getTextInfo?: () => { direction: 'ltr' | 'rtl' };
    textInfo?: { direction: 'ltr' | 'rtl' };
  };
  const direction = info.getTextInfo?.().direction ?? info.textInfo?.direction;
  if (direction) return direction;
  return EMAIL_LOCALES.find(entry => entry.code === locale)?.direction;
}
