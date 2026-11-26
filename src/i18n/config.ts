import { en } from './locales/en';
import type { LocaleCode, Messages } from './types';

// Registry of shipped catalogs. Each entry must satisfy `Messages`, so the
// compiler flags untranslated gaps the moment a new locale is added.
export const LOCALES: Record<LocaleCode, Messages> = {
  en,
};

export const SUPPORTED_LOCALES = Object.keys(LOCALES) as LocaleCode[];
export const DEFAULT_LOCALE: LocaleCode = 'en';

export const LOCALE_LABELS: Record<LocaleCode, string> = {
  en: 'English',
};

// English-only today: resolve to DEFAULT. Later, read a cookie/`Accept-Language`
// here and match against SUPPORTED_LOCALES before falling back.
export function detectLocale(): LocaleCode {
  return DEFAULT_LOCALE;
}

export function isSupported(locale: string): locale is LocaleCode {
  return (SUPPORTED_LOCALES as string[]).includes(locale);
}
