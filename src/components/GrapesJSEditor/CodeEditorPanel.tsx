'use client';

import { useEffect, useRef, useState } from 'react';

// Everything CodeMirror- and mjml-touching is imported from inside the
// mjml-code-editor package, whose node_modules actually provide those deps
// (blather's root package.json does not). The CodeMirror host and the
// mjml-browser-backed compile step therefore resolve correctly through
// webpack's upward node_modules walk from that package folder.
import { createMjmlEditorController } from '../../../packages/mjml-code-editor/src/controller';
import { buildPreviewDocument } from '../../../packages/mjml-code-editor/src/preview';
import { createCodeMirrorHost } from '../../../packages/mjml-code-editor/src/react/codeMirror';
import { DEVICE_PRESETS } from '../../../packages/mjml-code-editor/src/types';
import type { CompileResult, EditorDiagnostic } from '../../../packages/mjml-code-editor/src/types';
import { SAMPLE_MJML } from '../../../packages/mjml-code-editor/src/sample';

import { useEditor } from './EditorContext';
import type { CodeEditorHandle } from './types';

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
export function CodeEditorPanel() {
  const { takePendingCodeSource, registerCodeHandle, device } = useEditor();

  const editorMountRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [previewDoc, setPreviewDoc] = useState<string>('');
  const [diagnostics, setDiagnostics] = useState<EditorDiagnostic[]>([]);

  // The controller + CodeMirror host are created imperatively (they own the
  // DOM) and live in refs so the registered handle stays stable for the life
  // of the panel. Rebuilt only on mount/unmount.
  const controllerRef = useRef<ReturnType<typeof createMjmlEditorController> | null>(null);

  useEffect(() => {
    const mount = editorMountRef.current;
    if (!mount) return;

    // Seed from the MJML captured when we left the basic editor, else sample.
    const initialSource = takePendingCodeSource() ?? SAMPLE_MJML;

    const controller = createMjmlEditorController({
      initialSource,
      debounceMs: 300,
      device,
    });
    controllerRef.current = controller;

    const view = createCodeMirrorHost({
      parent: mount,
      initialDoc: initialSource,
      onChange: src => controller.setSource(src),
    });

    // Render preview + diagnostics whenever a debounced compile settles.
    const offCompiled = controller.on('compiled', (result: CompileResult) => {
      setPreviewDoc(buildPreviewDocument(result.html, { device: controller.getDevicePreset() }));
      setDiagnostics(result.diagnostics);
    });

    // Reflect source edits / device switches immediately so the compiling
    // indicator and device frame stay fresh between compiles.
    const offChange = controller.on('change', state => {
      // Rebuild the srcdoc to honour a new device width without a recompile.
      const last = state.lastResult;
      if (last) {
        setPreviewDoc(buildPreviewDocument(last.html, { device: controller.getDevicePreset() }));
      }
    });

    const offError = controller.on('error', err => {
      setDiagnostics([{ message: err.message, severity: 'error' }]);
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
    };
    registerCodeHandle(handle);

    return () => {
      registerCodeHandle(null);
      offCompiled();
      offChange();
      offError();
      view.destroy();
      controller.dispose();
      controllerRef.current = null;
    };
    // mount once; device changes are synced via the separate effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the preview device in lock-step with the shared canvas device.
  useEffect(() => {
    controllerRef.current?.setDevice(device);
  }, [device]);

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
      className="code-editor"
      ref={containerRef}
      style={{ gridTemplateColumns: `minmax(0, ${splitPct}%) 8px minmax(0, 1fr)` }}
    >
      <div className="code-pane">
        <div className="code-editor-host" ref={editorMountRef} />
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
        <div className="preview-stage">
          <iframe
            ref={iframeRef}
            className={`preview-frame${isMobile ? ' is-mobile' : ''}`}
            style={{ width: previewWidth }}
            title="MJML preview"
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
