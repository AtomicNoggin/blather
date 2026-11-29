'use client';
import beautify from 'js-beautify';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from '@/i18n';
import { createMjmlEditorController } from '../../../packages/mjml-code-editor/src/controller';
import { buildPreviewDocument } from '../../../packages/mjml-code-editor/src/preview';
import { createCodeMirrorHost } from '../../../packages/mjml-code-editor/src/react/codeMirror';
import {
  lockHeadElements,
  preserveLockedHead,
} from '../../../packages/mjml-code-editor/src/react/lockedHead';
import { DEVICE_PRESETS } from '../../../packages/mjml-code-editor/src/types';
import type { CompileResult, EditorDiagnostic } from '../../../packages/mjml-code-editor/src/types';
import { SAMPLE_MJML } from '../../../packages/mjml-code-editor/src/sample';

import { useEditor } from './EditorContext';
import { EditorToolbar } from './EditorToolbar';
import { minifyHtml } from '../../lib/htmlMinifier';
import type { CodeEditorHandle } from './types';

// ---------------------------------------------------------------------------
// Editor format settings persisted in localStorage
// ---------------------------------------------------------------------------

interface CodeEditorSettings {
  indentSize: number;
  wrapLines: boolean;
  wrapLength: number;
  showHtml: boolean;
  compressHtml: boolean;
}

const SETTINGS_KEY = 'blather-code-editor-settings';

const DEFAULT_SETTINGS: CodeEditorSettings = {
  indentSize: 2,
  wrapLines: true,
  wrapLength: 80,
  showHtml: false,
  compressHtml: false,
};

function readCodeEditorSettings(): CodeEditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CodeEditorSettings>;
    return {
      indentSize: clampInt(parsed.indentSize, 0, 8, 2),
      wrapLines: typeof parsed.wrapLines === 'boolean' ? parsed.wrapLines : true,
      wrapLength: clampInt(parsed.wrapLength, 40, 160, 80),
      showHtml: typeof parsed.showHtml === 'boolean' ? parsed.showHtml : false,
      compressHtml: typeof parsed.compressHtml === 'boolean' ? parsed.compressHtml : false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function writeCodeEditorSettings(s: CodeEditorSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable – silently ignore */
  }
}

function clampInt(v: unknown, lo: number, hi: number, fallback: number): number {
  const n = typeof v === 'number' ? Math.round(v) : NaN;
  if (Number.isNaN(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

// Shared beautifier so the Format button, the initial seed, and the read-only
// compiled-HTML pane all format identically from the active settings.
function beautifyHtml(src: string, s: CodeEditorSettings): string {
  return beautify.html(src, {
    indent_size: s.indentSize, // eslint-disable-line camelcase
    wrap_attributes_indent_size: s.indentSize, // eslint-disable-line camelcase
    wrap_line_length: s.wrapLines ? s.wrapLength : 0, // eslint-disable-line camelcase
    max_preserve_newlines: 0, // eslint-disable-line camelcase
    preserve_newlines: false, // eslint-disable-line camelcase
  });
}

function beautifyMjml(src: string, settings: CodeEditorSettings): string {
  return preserveLockedHead(src, beautifyHtml(src, settings));
}

// Fail-open minify for the compiled-HTML source view. The minifier's contract
// throws on <script>/<textarea>; MJML-compiled output shouldn't contain them,
// but this sits in the reactive compile path, so a throw must degrade to the
// raw text rather than break compilation or the UI.
function safeMinifyHtml(src: string): string {
  try {
    return minifyHtml(src);
  } catch {
    return src;
  }
}

// Display text for the read-only HTML pane: the raw compiled HTML, or its
// minified form when the Compress toggle is on. Kept as a pure helper so the
// pane-seed path and the live re-sync path derive the same value.
function renderHtmlText(raw: string, compress: boolean): string {
  return compress ? safeMinifyHtml(raw) : raw;
}

// Copy text to the clipboard. Uses the async Clipboard API when available
// (secure contexts) and falls back to a hidden textarea + execCommand for
// insecure contexts. Resolves true on success, false on rejection/failure.
async function writeToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea path below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------

/**
 * The "code" half of the dual-mode editor: a CodeMirror MJML source pane
 * driving a live compiled HTML preview.
 *
 * It mounts only while mode === 'code'. On mount it seeds itself from the
 * freshest MJML the provider staged when we left the basic editor (falling
 * back to SAMPLE_MJML on first-ever entry). It registers an imperative
 * handle into the provider so that leaving code mode can push the typed
 * source straight back into GrapesJS.
 */
// One-line compile summary shown beneath the toolbar, mirroring the playground's
// renderDiagnostics(): 'clean' = compiled with no diagnostics, 'warn' = compiled
// but with a warning, 'err' = failed/crashed, 'blank' = transient while typing.
type CompileStatus =
  | { kind: 'blank' }
  | { kind: 'clean' }
  | { kind: 'warn'; text: string }
  | { kind: 'err'; text: string };

function summarizeCompile(diagnostics: EditorDiagnostic[]): CompileStatus {
  if (diagnostics.length === 0) return { kind: 'clean' };
  const errs = diagnostics.filter(d => d.severity === 'error');
  const top = (errs.length ? errs : diagnostics)[0];
  const loc = typeof top.line === 'number' ? `${top.line}:${top.column ?? 0} ` : '';
  const text = `${errs.length ? 'Error' : 'Warning'} ${loc}${top.tagName ? `${top.tagName}: ` : ''}${top.message}`;
  return errs.length ? { kind: 'err', text } : { kind: 'warn', text };
}

export function CodeEditorPanel() {
  const t = useTranslations('code');
  const { takePendingCodeSource, registerCodeHandle, device } = useEditor();

  const editorMountRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [previewDoc, setPreviewDoc] = useState<string>('');
  const [diagnostics, setDiagnostics] = useState<EditorDiagnostic[]>([]);
  // Single summary line under the toolbar. Blanked to { kind: 'blank' } the
  // moment the user types; repopulated by the next settled compile. See
  // summarizeCompile / the compiled + error subscriptions below.
  const [compileStatus, setCompileStatus] = useState<CompileStatus>({ kind: 'blank' });
  const [formatError, setFormatError] = useState('');
  // Beautified compiled HTML mirrored into the read-only lower code view
  // whenever the Show HTML split is active. Also seeds that view on mount.
  const [htmlSrc, setHtmlSrc] = useState('');

  // The controller + CodeMirror host are created imperatively (they own the
  // DOM) and live in refs so the registered handle stays stable for the life
  // of the panel. Rebuilt only on mount/unmount.
  const controllerRef = useRef<ReturnType<typeof createMjmlEditorController> | null>(null);
  // CodeMirror host, kept in a ref so the toolbar's Format action can push
  // re-formatted source back into the editor without owning CodeMirror here.
  const viewRef = useRef<ReturnType<typeof createCodeMirrorHost> | null>(null);
  // Read-only CodeMirror host for the compiled-HTML pane, plus its mount node
  // and the latest beautified HTML (kept in a ref so the create/destroy effect
  // and the compile handlers can drive it without re-running on each edit).
  const htmlMountRef = useRef<HTMLDivElement>(null);
  const htmlViewRef = useRef<ReturnType<typeof createCodeMirrorHost> | null>(null);
  const htmlSrcRef = useRef('');

  // Format preferences (indent size / line wrapping) seeded from, and
  // persisted back to, localStorage so they survive reloads like the theme.
  const [settings, setSettings] = useState<CodeEditorSettings>(() => readCodeEditorSettings());
  // Mirror of `settings` for use inside the mount-once effect and the
  // imperative format handler, which can't read the latest render's closure.
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
    writeCodeEditorSettings(settings);
  }, [settings]);

  // Whether the read-only compiled-HTML pane is shown beneath the editor.
  // Derived from the persisted settings so the split survives reloads.
  const showHtml = settings.showHtml;
  const setShowHtml = (next: boolean) => setSettings(s => ({ ...s, showHtml: next }));

  // Whether the read-only HTML pane shows minified HTML. Persisted toggle like
  // showHtml. Derives the pane text from the raw compiled HTML so flipping it
  // re-derives instantly without a recompile.
  const compressHtml = settings.compressHtml;
  const setCompressHtml = (next: boolean) => setSettings(s => ({ ...s, compressHtml: next }));
  const displayHtml = useMemo(() => renderHtmlText(htmlSrc, compressHtml), [htmlSrc, compressHtml]);

  // Brief status for the Copy button ('idle' | 'copied' | 'failed').
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | undefined>(undefined);

  // Copy exactly what the read-only HTML pane currently shows (raw, or minified
  // when the Compress toggle is on) to the system clipboard, with short feedback.
  const copyHtml = async () => {
    const ok = await writeToClipboard(displayHtml);
    setCopyState(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== undefined) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 1600);
  };

  useEffect(
    () => () => {
      if (copyTimerRef.current !== undefined) window.clearTimeout(copyTimerRef.current);
    },
    []
  );

  // Re-format the current editor buffer using the active settings and write
  // the result back into CodeMirror + the controller (triggering a recompile).
  const formatCode = () => {
    const view = viewRef.current;
    const controller = controllerRef.current;
    if (!view || !controller) return;
    try {
      const formatted = beautifyMjml(view.getValue(), settingsRef.current);
      view.setFormattedValue(formatted);
      controller.setSource(formatted);
      controller.refresh();
      setFormatError('');
    } catch (error) {
      setFormatError(
        t('formatError', { message: error instanceof Error ? error.message : String(error) })
      );
    }
  };

  useEffect(() => {
    const mount = editorMountRef.current;
    if (!mount) return;

    // Seed from the MJML captured when we left the basic editor, else sample.
    const fmt = settingsRef.current;
    const source = takePendingCodeSource() ?? '';
    let initialSource = source;
    try {
      initialSource = beautifyMjml(source, fmt);
    } catch (error) {
      setFormatError(
        t('formatError', { message: error instanceof Error ? error.message : String(error) })
      );
    }
    const controller = createMjmlEditorController({
      initialSource,
      debounceMs: 300,
      device,
    });
    controllerRef.current = controller;

    const view = createCodeMirrorHost({
      parent: mount,
      initialDoc: initialSource,
      extensions: lockHeadElements(t('lockedHead')),
      // User keystrokes feed the controller AND blank the summary line so it
      // only reappears once the debounced compile settles (see 'compiled').
      onChange: src => {
        setCompileStatus({ kind: 'blank' });
        controller.setSource(src);
      },
    });
    viewRef.current = view;

    // Raw compiled HTML mirrored into the read-only code view. Deliberately
    // NOT beautified — the view shows exactly what the Preview pane receives.
    const refreshHtml = (resultHtml: string) => {
      htmlSrcRef.current = resultHtml;
      setHtmlSrc(resultHtml);
    };

    // Render preview + diagnostics whenever a debounced compile settles.
    const offCompiled = controller.on('compiled', (result: CompileResult) => {
      setDiagnostics(result.diagnostics);
      setCompileStatus(summarizeCompile(result.diagnostics));
      refreshHtml(result.html);
    });

    // Surface the latest compile's HTML to the display layer; the preview
    // effect (declared below) rebuilds the srcdoc whenever that HTML or the
    // device changes, so we no longer touch previewDoc here.
    const offChange = controller.on('change', state => {
      const last = state.lastResult;
      if (last) refreshHtml(last.html);
    });

    const offError = controller.on('error', err => {
      setDiagnostics([{ message: err.message, severity: 'error' }]);
      setCompileStatus({
        kind: 'err',
        text: t('status.crashed', { message: err.message }),
      });
    });

    // Seed a synchronous compile pass so the preview isn't blank on entry.
    controller.setSource(initialSource);
    controller.refresh();

    // Expose an imperative bridge so the provider can pull/push source when
    // the mode flips without owning CodeMirror itself.
    const handle: CodeEditorHandle = {
      getSource: () => view.getValue(),
      setSource: src => {
        view.setValue(src);
        controller.setSource(src);
        controller.refresh();
      },
      undo: () => {
        view.undo();
      },
      redo: () => {
        view.redo();
      },
    };
    registerCodeHandle(handle);

    return () => {
      registerCodeHandle(null);
      offCompiled();
      offChange();
      offError();
      view.destroy();
      controller.dispose();
      viewRef.current = null;
      controllerRef.current = null;
    };
    // mount once; device changes are synced via the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the preview device in lock-step with the shared canvas device.
  useEffect(() => {
    controllerRef.current?.setDevice(device);
  }, [device]);

  // Build the preview srcdoc from the *displayed* HTML (raw, or minified when the
  // Compress HTML toggle is on). Deriving the preview here instead of in the
  // compile handlers means the visual output always reflects the exact bytes in
  // the HTML pane, so flipping Compress re-renders the preview from the
  // minified document — a visual proof the minifier is lossless. Declared after
  // the device effect above so setDevice() has applied before we read the preset.
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setPreviewDoc(buildPreviewDocument(displayHtml, { device: controller.getDevicePreset() }));
  }, [displayHtml, device]);

  // Create the read-only HTML view when the pane is opened and tear it down
  // when it closes. Seeded from the last compiled HTML so re-opening keeps the
  // previous buffer. Lives separately from the mount-once editor effect so the
  // main editor is never rebuilt when toggling the pane.
  useEffect(() => {
    if (!showHtml) return;
    const mount = htmlMountRef.current;
    if (!mount) return;
    const htmlView = createCodeMirrorHost({
      parent: mount,
      initialDoc: renderHtmlText(htmlSrcRef.current, settingsRef.current.compressHtml),
      readOnly: true,
      language: 'html',
    });
    htmlViewRef.current = htmlView;
    return () => {
      htmlView.destroy();
      htmlViewRef.current = null;
    };
  }, [showHtml]);

  // Keep the visible HTML view in sync with freshly compiled HTML while it's
  // open (the create effect above only seeds the initial content).
  useEffect(() => {
    if (!showHtml) return;
    // Push the derived (optionally minified) text so the Compress toggle takes
    // effect immediately, without waiting for the next compile.
    htmlViewRef.current?.setValue(displayHtml);
  }, [showHtml, displayHtml]);

  // Vertical split between the MJML editor (top) and the HTML view (bottom).
  const codeStackRef = useRef<HTMLDivElement>(null);
  const draggingVRef = useRef(false);
  const [vertPct, setVertPct] = useState(50);

  const onSplitVDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingVRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.classList.add('nosel');
  };
  const onSplitVMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingVRef.current) return;
    const box = codeStackRef.current?.getBoundingClientRect();
    if (!box) return;
    const pct = ((e.clientY - box.top) / box.height) * 100;
    setVertPct(Math.min(80, Math.max(20, pct)));
  };
  const onSplitVUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingVRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    document.body.classList.remove('nosel');
  };

  // Horizontal split between the CodeMirror source and the preview. Dragging
  // the divider retunes the percentage, clamped so neither pane vanishes.
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [splitPct, setSplitPct] = useState(50);

  const onSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.classList.add('nosel');
  };
  const onSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const box = containerRef.current?.getBoundingClientRect();
    if (!box) return;
    const pct = ((e.clientX - box.left) / box.width) * 100;
    setSplitPct(Math.min(80, Math.max(20, pct)));
  };
  const onSplitPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    document.body.classList.remove('nosel');
  };

  // Mirror the shared canvas device into the preview: shrink the iframe
  // viewport to the device's preset width so mjml's responsive rules reflow
  // exactly as on the basic canvas. Derived straight from context so the
  // freshly-mounted panel shows the device that was already selected.
  const previewWidth = DEVICE_PRESETS[device].width;
  const isMobile = device === 'mobile';

  return (
    <div
      className="te code-editor"
      ref={containerRef}
      style={{ gridTemplateColumns: `minmax(0, ${splitPct}%) 8px minmax(0, 1fr)` }}
    >
      <div className="code-pane">
        <div className="code-toolbar">
          <button type="button" className="btn" onClick={formatCode}>
            {t('formatCode')}
          </button>

          <label className="code-toolbar-field">
            {t('indentSize')}
            <input
              type="number"
              min={0}
              max={8}
              step={1}
              value={settings.indentSize}
              onChange={e =>
                setSettings(s => ({
                  ...s,
                  indentSize: clampInt(Number(e.target.value), 0, 8, s.indentSize),
                }))
              }
            />
          </label>

          <label className="code-toolbar-field code-toolbar-check">
            <input
              type="checkbox"
              checked={settings.wrapLines}
              onChange={e => setSettings(s => ({ ...s, wrapLines: e.target.checked }))}
            />
            {t('wrapLines')}
          </label>

          <label className="code-toolbar-field">
            {t('wrapTo')}
            <input
              type="number"
              min={40}
              max={160}
              step={10}
              disabled={!settings.wrapLines}
              value={settings.wrapLength}
              onChange={e =>
                setSettings(s => ({
                  ...s,
                  wrapLength: clampInt(Number(e.target.value), 40, 160, s.wrapLength),
                }))
              }
            />
            {t('wrapChars')}
          </label>

          <button
            type="button"
            className="btn code-toolbar-spacer"
            aria-pressed={showHtml}
            onClick={() => setShowHtml(!showHtml)}
            title={showHtml ? t('hideHtmlTitle') : t('showHtmlTitle')}
          >
            {showHtml ? t('hideHtml') : t('showHtml')}
          </button>
        </div>

        {formatError && (
          <div className="compile-status compile-status-err" role="alert">
            {formatError}
          </div>
        )}

        <div
          className={`compile-status compile-status-${compileStatus.kind}`}
          aria-live="polite"
          aria-atomic="true"
        >
          {compileStatus.kind === 'clean' && t('status.clean')}
          {compileStatus.kind === 'warn' && compileStatus.text}
          {compileStatus.kind === 'err' && compileStatus.text}
        </div>

        <div
          className="code-stack"
          ref={codeStackRef}
          style={
            showHtml ? { gridTemplateRows: `minmax(0, ${vertPct}%) 8px minmax(0, 1fr)` } : undefined
          }
          data-split={showHtml ? 'split' : 'full'}
        >
          <div className="code-editor-host" ref={editorMountRef} />

          {showHtml && (
            <>
              <div
                className="code-resizer-v"
                role="separator"
                aria-orientation="horizontal"
                tabIndex={0}
                onPointerDown={onSplitVDown}
                onPointerMove={onSplitVMove}
                onPointerUp={onSplitVUp}
              />
              <div className="html-pane">
                <div className="html-toolbar">
                  <label className="code-toolbar-field code-toolbar-check">
                    <input
                      type="checkbox"
                      checked={compressHtml}
                      onChange={e => setCompressHtml(e.target.checked)}
                    />
                    {t('compressHtml')}
                  </label>
                  <button
                    type="button"
                    className="btn code-toolbar-spacer"
                    onClick={copyHtml}
                    title={t('copyTitle')}
                  >
                    {copyState === 'copied'
                      ? t('copied')
                      : copyState === 'failed'
                        ? t('copyFailed')
                        : t('copy')}
                  </button>
                </div>
                <div className="html-editor-host" ref={htmlMountRef} />
              </div>
            </>
          )}
        </div>
      </div>

      <div
        className="panel-resizer vt-resizer-left"
        role="separator"
        aria-orientation="vertical"
        tabIndex={0}
        onPointerDown={onSplitPointerDown}
        onPointerMove={onSplitPointerMove}
        onPointerUp={onSplitPointerUp}
      />

      <div className="preview-pane">
        <EditorToolbar />
        <div className="preview-stage">
          <iframe
            ref={iframeRef}
            className={`preview-frame${isMobile ? ' is-mobile' : ''}`}
            style={{ width: previewWidth }}
            title={t('previewTitle')}
            sandbox="allow-same-origin"
            srcDoc={previewDoc}
          />
        </div>

        {diagnostics.length > 0 && (
          <ul className="diagnostic-list">
            {diagnostics.map((d, i) => (
              <li key={i} className={`diagnostic diagnostic-${d.severity}`}>
                <span className="diagnostic-msg">
                  {d.tagName ? `${d.tagName}: ` : ''}
                  {d.message}
                </span>
                {typeof d.line === 'number' && (
                  <span className="diagnostic-pos">
                    {d.line}:{d.column ?? 0}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
