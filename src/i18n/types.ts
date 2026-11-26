import { en } from './locales/en';

type DeepPartialReadonly<T> = T extends string
  ? string
  : T extends readonly unknown[]
    ? T
    : { readonly [K in keyof T]: DeepPartialReadonly<T[K]> };

// English is the source of truth for shape; it's fully specified so the
// mapped type resolves to a strict object type (strings widened to string).
type Shape = {
  -readonly [K in keyof typeof en]: DeepPartialReadonly<(typeof en)[K]>;
};
type DeepStringify<T> = T extends string ? string : { [K in keyof T]: DeepStringify<T[K]> };

export type Messages = DeepStringify<Shape>;
export type LocaleCode = 'en';
