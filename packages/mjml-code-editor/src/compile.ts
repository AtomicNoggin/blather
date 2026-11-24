/**
 * Thin, defensive wrapper over `mjml-browser`.
 *
 * The mjml.io playground compiles client-side; the plain `mjml` npm
 * package is Node-only (it pulls `fs`/`vm` for `mj-include`), so the
 * browser equivalent `mjml-browser` is used here. Its `parse()` /
 * callable form returns `{ html, errors }`; we normalize that into a
 * CompileResult with line/column-tagged diagnostics for the editor's
 * bottom strip.
 *
 * A compiler can be injected for tests or SSR; otherwise it is lazily
 * imported so bundlers only pull `mjml-browser` on the client.
 */

import type { CompileOptions, CompileResult, EditorDiagnostic } from './types';

export type MjmlCompiler = (
  source: string,
  options?: Record<string, unknown>
) => { html?: string; errors?: unknown[] };

interface RawMjmlError {
  message?: string;
  line?: number;
  column?: number;
  tag?: string;
  /* The mjml parser flags non-standard attributes as "nonStandardAttributes". */
  nonStandardAttributes?: string[];
}

function toDiagnostic(raw: RawMjmlError): EditorDiagnostic {
  const hasMessage = typeof raw.message === 'string' && raw.message.length > 0;
  return {
    message: hasMessage ? (raw.message as string) : 'Unknown MJML error',
    line: typeof raw.line === 'number' ? raw.line : undefined,
    column: typeof raw.column === 'number' ? raw.column : undefined,
    tagName: typeof raw.tag === 'string' ? raw.tag : undefined,
    /* Position-less advisories (bad nesting, unknown props) are warnings;
 we still mark them warnings so they never fail the document. */
    severity: hasMessage && typeof raw.line === 'number' ? 'error' : 'warning',
  };
}

export function isBlank(source: string): boolean {
  return source.trim().length === 0;
}

export async function compile(
  source: string,
  options: CompileOptions = {},
  inject?: MjmlCompiler
): Promise<CompileResult> {
  if (isBlank(source)) {
    return { ok: true, html: '', diagnostics: [], isEmpty: true };
  }

  const compiler = inject ?? (await import('mjml-browser')).default;

  const mjmlOptions: Record<string, unknown> = {
    keepComments: options.keepComments ?? true,
    softValidations: options.softValidations ?? true,
    validationLevel: options.validationLevel ?? 'soft',
    /* Never touch the filesystem in a browser context. */
    filePath: undefined,
  };

  try {
    const parsed = compiler(source, mjmlOptions);
    const diagnostics = Array.isArray(parsed.errors)
      ? parsed.errors.map(e => toDiagnostic(e as RawMjmlError))
      : [];
    const html = typeof parsed.html === 'string' ? parsed.html : '';
    const hasErrors = diagnostics.some(d => d.severity === 'error');
    return {
      ok: !hasErrors,
      html,
      diagnostics,
      isEmpty: false,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      html: '',
      isEmpty: false,
      diagnostics: [{ message, severity: 'error' }],
    };
  }
}
