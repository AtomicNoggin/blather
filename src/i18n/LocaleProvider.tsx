'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { detectLocale } from './config';
import { translate } from './messages';
import type { LocaleCode } from './types';

type TFunc = (key: string, vars?: Record<string, string | number>) => string;

interface Ctx {
  locale: LocaleCode;
  /** Binds `t` to a namespace prefix, e.g. `useTranslations('code')`. */
  useT: (ns?: string) => TFunc;
}

const LocaleContext = createContext<Ctx | null>(null);

export function LocaleProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: LocaleCode;
}) {
  // English-only for now: the provider resolves once. Later this becomes a
  // useState seeded from a cookie/Accept-Language, with setLocale exposed on
  // the context so a UI LanguageSwitcher can re-render the tree.
  const locale = useMemo<LocaleCode>(() => initialLocale ?? detectLocale(), [initialLocale]);

  const value = useMemo<Ctx>(() => {
    const t =
      (ns?: string): TFunc =>
      (key, vars) =>
        translate(locale, ns ? `${ns}.${key}` : key, vars);
    return { locale, useT: t };
  }, [locale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function requireCtx(): Ctx {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useT/useLocale must be used within <LocaleProvider>');
  return ctx;
}

/** Namespace-bound translator. Pass a key from the catalog's top-level section,
 * e.g. `useTranslations('code')` → `t('status.crash', { message })`.
 * Call with no args to address the catalog root, e.g. `t('common.loadingEditor')`. */
export function useTranslations(ns?: string): TFunc {
  return requireCtx().useT(ns);
}

export function useLocale(): LocaleCode {
  return requireCtx().locale;
}
