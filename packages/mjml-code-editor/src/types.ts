/**
 * Public type surface for @blather/mjml-code-editor.
 *
 * This mirrors the responsibilities of the mjml.io/try-it-live editor:
 * a raw MJML source document, a debounced compile step driven by
 * `mjml-browser`, a preview renderer, share/encode helpers, and
 * device-aware output. Everything here is intentionally headless so a
 * React (or any) wrapper can bind to the imperative controller.
 */

export type DeviceName = 'desktop' | 'mobile';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface EditorDiagnostic {
  /** Human-readable message produced by the MJML parser. */
  message: string;
  /** 1-based line number when the parser reports a position. */
  line?: number;
  /** 1-based column number when the parser reports a position. */
  column?: number;
  severity: DiagnosticSeverity;
  /** Original selector/tag the diagnostic refers to, when available. */
  tagName?: string;
}

export interface CompileResult {
  /** Whether compilation succeeded (no error-severity diagnostics). */
  ok: boolean;
  /** Compiled HTML ready to be rendered into the preview iframe. */
  html: string;
  /** Normalized parser/validation findings for the bottom strip. */
  diagnostics: EditorDiagnostic[];
  /** True when the source was empty/whitespace. */
  isEmpty: boolean;
}

export interface CompileOptions {
  /** Forwarded to mjml-browser `parse` (e.g. keepComments, softValidations). */
  keepComments?: boolean;
  softValidations?: boolean;
  /** Resolve `mj-include` files. Browser build only supports URL/data URIs. */
  validationLevel?: 'strict' | 'soft' | 'skip';
}

export interface DevicePreset {
  name: DeviceName;
  /** Preview viewport width in pixels applied to the device frame. */
  width: number;
}

export const DEVICE_PRESETS: Record<DeviceName, DevicePreset> = {
  desktop: { name: 'desktop', width: 800 },
  mobile: { name: 'mobile', width: 375 },
};

/**
 * Events emitted by the editor controller, consumed by the UI wrapper.
 */
export interface EditorEvents {
  /** Fired whenever the source changes (immediately, pre-debounce). */
  change: (state: ControllerState) => void;
  /** Fired once a debounced compile settles. */
  compiled: (result: CompileResult) => void;
  /** Fired when compile throws fatally (distinct from validation errors). */
  error: (error: Error) => void;
}

export type EditorEventName = keyof EditorEvents;

export interface ControllerState {
  source: string;
  device: DeviceName;
  compiling: boolean;
  lastResult: CompileResult | null;
}
