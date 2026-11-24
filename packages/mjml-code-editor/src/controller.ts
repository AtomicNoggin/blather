/**
 * Imperative controller: the headless heart of the try-it-live clone.
 *
 * It does NOT touch the DOM or CodeMirror. It owns:
 * - source text (whatever feeds it, e.g. CodeMirror updates)
 * - debounced recompilation through compile()
 * - the current preview device + the latest CompileResult
 * - a tiny event bus a UI wrapper subscribes to
 *
 * Flow: setSource() fires `change` immediately (so a gutter/diff can
 * react) then schedules a debounced `compiled`. Errors bubble via
 * `error`. The wrapper renders the iframe from `compiled.html` and the
 * diagnostics strip from `compiled.diagnostics`.
 */

import { compile, type MjmlCompiler } from './compile';
import { debounce } from './debounce';
import {
  DEVICE_PRESETS,
  type ControllerState,
  type CompileOptions,
  type DeviceName,
  type EditorEventName,
  type EditorEvents,
} from './types';

export interface ControllerOptions {
  /** Initial MJML source (defaults empty). */
  initialSource?: string;
  /** Debounce window for recompilation (ms). Default 500. */
  debounceMs?: number;
  /** Compile options forwarded to mjml-browser. */
  compileOptions?: CompileOptions;
  /** Starting device. Default 'desktop'. */
  device?: DeviceName;
  /** Inject a compiler for tests / SSR (skips mjml-browser import). */
  compiler?: MjmlCompiler;
}

export class MjmlEditorController {
  private source = '';
  private device: DeviceName;
  private compiling = false;
  private lastResult: ControllerState['lastResult'] = null;
  private readonly debounceMs: number;
  private readonly compileOptions: CompileOptions;
  private readonly compiler?: MjmlCompiler;
  private readonly listeners: {
    [K in EditorEventName]?: Array<EditorEvents[K]>;
  } = {};
  private readonly schedule: ReturnType<typeof debounce<[source: string]>>;

  constructor(options: ControllerOptions = {}) {
    this.source = options.initialSource ?? '';
    this.device = options.device ?? 'desktop';
    this.debounceMs = options.debounceMs ?? 500;
    this.compileOptions = options.compileOptions ?? {};
    this.compiler = options.compiler;
    this.schedule = debounce((src: string) => void this.runCompile(src), this.debounceMs);
  }

  /* ---------- subscriptions ---------- */

  on<K extends EditorEventName>(event: K, handler: EditorEvents[K]): () => void {
    const list = (this.listeners[event] ??= []) as Array<EditorEvents[K]>;
    list.push(handler);
    return () => {
      const idx = list.indexOf(handler);
      if (idx >= 0) list.splice(idx, 1);
    };
  }

  private emit<K extends EditorEventName>(event: K, ...args: Parameters<EditorEvents[K]>): void {
    const list = this.listeners[event] as Array<EditorEvents[K]> | undefined;
    if (!list) return;
    for (const handler of [...list]) {
      (handler as (...a: Parameters<EditorEvents[K]>) => void)(...args);
    }
  }

  /* ---------- read ---------- */

  getState(): ControllerState {
    return {
      source: this.source,
      device: this.device,
      compiling: this.compiling,
      lastResult: this.lastResult,
    };
  }

  getDevicePreset() {
    return DEVICE_PRESETS[this.device];
  }

  /* ---------- write ---------- */

  /** Feed new source (e.g. from CodeMirror). Schedules a recompile. */
  setSource(source: string): void {
    this.source = source;
    this.emit('change', this.getState());
    this.schedule(source);
  }

  /** Force an immediate compile, bypassing the debounce timer. */
  refresh(): void {
    this.schedule.flush();
  }

  /** Switch the preview device; recomputes nothing but notifies `change`. */
  setDevice(device: DeviceName): void {
    if (device === this.device) return;
    this.device = device;
    this.emit('change', this.getState());
  }

  dispose(): void {
    this.schedule.cancel();
    (Object.keys(this.listeners) as EditorEventName[]).forEach(k => {
      delete this.listeners[k];
    });
  }

  /* ---------- internals ---------- */

  private async runCompile(source: string): Promise<void> {
    /* Ignore stale runs if source changed mid-flight. */
    this.compiling = true;
    try {
      const result = await compile(source, this.compileOptions, this.compiler);
      if (source !== this.source) return;
      this.lastResult = result;
      this.compiling = false;
      this.emit('compiled', result);
    } catch (err) {
      this.compiling = false;
      this.emit('error', err instanceof Error ? err : new Error(String(err)));
    }
  }
}

export function createMjmlEditorController(options?: ControllerOptions) {
  return new MjmlEditorController(options);
}
