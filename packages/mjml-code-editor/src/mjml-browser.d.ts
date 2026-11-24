/**
 * Ambient typings for `mjml-browser`, which ships no declaration file.
 *
 * The runtime parse/callable form accepts (source, options) and returns
 * `{ html, errors }`. Errors are objects with optional
 * message/line/column/tag fields. Intentionally loose (errors as a
 * known-shape array) so compile.ts owns normalization/casting.
 */
declare module 'mjml-browser' {
  export interface MjmlParseError {
    message?: string;
    line?: number;
    column?: number;
    tag?: string;
    nonStandardAttributes?: string[];
    [key: string]: unknown;
  }
  export interface MjmlParsedResult {
    html?: string;
    errors?: MjmlParseError[];
  }
  export type MjmlOptions = Record<string, unknown>;
  export default function mjml(source: string, options?: MjmlOptions): MjmlParsedResult;
}
