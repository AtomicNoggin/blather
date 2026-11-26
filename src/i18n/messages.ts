import { LOCALES } from './config';
import type { LocaleCode, Messages } from './types';

type Vars = Record<string, string | number>;

function lookup(messages: Messages, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[part] : undefined,
      messages
    );
}

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, name) =>
    name in vars ? String(vars[name]) : `{${name}}`
  );
}

/** Translate `key`. If the resolved value is an array (plural), `vars.count`
 * selects `array[0]` (count === 1) or `array[1]` (otherwise) before interpolation. */
export function translate(locale: LocaleCode, key: string, vars?: Vars): string {
  const value = lookup(LOCALES[locale], key);
  if (typeof value === 'string') return interpolate(value, vars);
  if (Array.isArray(value)) {
    const [singular, plural] = value as [string, string];
    const pick = vars && Number(vars.count) === 1 ? singular : (plural ?? singular);
    return interpolate(pick, vars);
  }
  if (process.env.NODE_ENV !== 'production') {
    throw new Error(`i18n: missing translation "${key}" for locale "${locale}"`);
  }
  return key;
}
