import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations, LOCALES, useLocale } from '@/i18n';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import pluginWebpage from 'grapesjs-preset-webpage';
import pluginMjml, { createEditorContext } from 'grapesjs-mjml';
import pluginProsemirror from 'grapesjs-prosemirror';
import { createTemplate, updateTemplate } from '@/lib/api';
import { SAMPLE_MJML } from '../../../packages/mjml-code-editor/src/sample';
import { DEVICES, STYLES_MOUNT, TRAITS_MOUNT } from './constants';
import { readStoredEditorMode, storeEditorMode } from './modeSettings';
import type {
  CodeEditorHandle,
  Device,
  EditorMode,
  GjsInstance,
  GjsPanel,
  GrapesJSEditorProps,
  Tab,
} from './types';
import { usePanelResizer } from './usePanelResizer';

// Wrap a synchronous DOM/React update in the View Transitions API when the
// browser supports it, so switching editor surfaces morphs instead of
// hard-swapping. Falls back to an immediate update otherwise (SSR, older
// browsers). Duration/easing live in globals.css (.gjs-editor-swap).
function runViewTransition(update: () => void) {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => unknown;
  };
  if (typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(update);
  } else {
    update();
  }
}

interface EditorContextValue extends GrapesJSEditorProps {
  canvasRef: React.RefObject<HTMLDivElement>;
  mainRef: React.RefObject<HTMLDivElement>;
  leftHandleRef: React.RefObject<HTMLDivElement>;
  rightHandleRef: React.RefObject<HTMLDivElement>;
  isLoaded: boolean;
  saving: boolean;
  status: string;
  tab: Tab;
  device: Device;
  mode: EditorMode;
  setTab: (tab: Tab) => void;
  handleDevice: (device: Device) => void;
  handleSave: () => void;
  handleMode: (mode: EditorMode) => void;
  registerCodeHandle: (handle: CodeEditorHandle | null) => void;
  /** Read and clear the MJML staged for the code editor (used once on mount). */
  takePendingCodeSource: () => string;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used within EditorProvider');
  return ctx;
}

function clearBuiltInPanels(editor: GjsInstance) {
  const collection = editor.Panels.getPanels();
  const panels: GjsPanel[] = [];
  for (let i = 0; i < collection.length; i++) {
    panels.push(collection.at(i));
  }
  panels.forEach(panel => editor.Panels.removePanel(panel));
}

export function EditorProvider(props: GrapesJSEditorProps & { children: React.ReactNode }) {
  const { templateId, templateName = 'Untitled', initialValue, onSaved, children } = props;
  const locale = useLocale();

  const canvasRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<GjsInstance | null>(null);
  // MJML load/retrieve wrapper from grapesjs-mjml. Normalizes self-closing
  // tags and mirrors the plugin's own import/export path. Built from the raw
  // grapesjs instance alongside instanceRef.
  const editorCtxRef = useRef<ReturnType<typeof createEditorContext> | null>(null);
  const refreshEditor = () => instanceRef.current?.refresh();
  const { mainRef, leftHandleRef, rightHandleRef } = usePanelResizer(220, 288, refreshEditor);

  const [isLoaded, setIsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState<Tab>('blocks');
  const [device, setDevice] = useState<Device>('desktop');
  const [mode, setMode] = useState<EditorMode>(() => readStoredEditorMode());

  // Imperative bridge to the code editor's controller, registered by
  // CodeEditorPanel while it is mounted. Null while in basic mode.
  const codeHandleRef = useRef<CodeEditorHandle | null>(null);
  // MJML captured from the basic editor when leaving it, consumed by
  // CodeEditorPanel on its next mount so it seeds from the freshest source.
  const pendingCodeSourceRef = useRef<string>(SAMPLE_MJML);

  const registerCodeHandle = (handle: CodeEditorHandle | null) => {
    codeHandleRef.current = handle;
  };

  const takePendingCodeSource = () => {
    return pendingCodeSourceRef.current;
  };

  useEffect(() => {
    if (!canvasRef.current || instanceRef.current) return;

    const editor = grapesjs.init({
      container: canvasRef.current,
      height: '100%',
      storageManager: false,
      panels: { defaults: [] },
      deviceManager: { devices: DEVICES },
      i18n: {
        locale,
        messages: { [locale]: LOCALES[locale].grapes },
      },
      // The local grapesjs-mjml build bundles its own copy of GrapesJS's
      // type declarations, so its Plugin type is nominally distinct from the
      // host grapejs instance even though both resolve to the same runtime
      // module (Next bundles a single Grapejs). Bridge the nominal type gap.
      plugins: [pluginMjml as unknown as typeof pluginWebpage],
      pluginsOpts: {
        pluginMjml: {},
        // pluginProsemirror: {}
      },
      domComponents: {
        disableTextInnerChilds: true,
      },
      canvas: {
        // ProseMirror's required styles (white-space: pre-wrap, selection, etc.)
        // are not injected into the canvas <iframe> by the bundled plugin, so we
        // vendor prosemirror-view's stylesheet into public/ and reference it here
        // by web-root URL (resolvable same-origin inside the iframe).
        styles: ['/prosemirror.css'],
      },
      blockManager: { appendTo: '#gjs-blocks' },
      layerManager: { appendTo: '#gjs-layers', showHover: true, showWrapper: false },
      styleManager: { appendTo: `#${STYLES_MOUNT}` },
      traitManager: { appendTo: `#${TRAITS_MOUNT}` },
      fromElement: true,
    });
    // Bridge grapesjs's Editor <-> grapesjs-mjml's (bundled, nominal) Editor
    // gap the same way the plugin option above is bridged.
    editorCtxRef.current = createEditorContext(
      editor as unknown as Parameters<typeof createEditorContext>[0]
    );
    const gjs = editor as unknown as GjsInstance;
    clearBuiltInPanels(gjs);
    // Ensure the canvas starts on desktop (explicit so it doesn't depend on DEVICES order).
    gjs.DeviceManager.select('desktop');
    instanceRef.current = gjs;
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    const ctx = editorCtxRef.current;
    const source = initialValue ?? SAMPLE_MJML;
    if (ctx && typeof source === 'string') {
      ctx.loadMjml(source);
    }
  }, [initialValue, isLoaded]);

  const handleDevice = (next: Device) => {
    setDevice(next);
    instanceRef.current?.DeviceManager.select(next);
  };

  // Switch between the visual (basic) editor and the MJML code editor.
  // Before flipping, pull the LATEST MJML out of whichever surface is
  // active and hand it to the one we are entering, so neither ever shows a
  // stale document. Leaving basic: serialize the GrapesJS document via the
  // wrapper's getMjml() (mjml-code command + empty-tag collapsing) and stage
  // it for the code editor. Leaving code: push the typed source back into
  // GrapesJS with loadMjml() (self-closing expansion + MJML-aware parse) and
  // refresh the canvas.
  const handleMode = (next: EditorMode) => {
    if (next === mode) return;
    const editor = instanceRef.current;
    const ctx = editorCtxRef.current;

    if (next === 'code') {
      if (ctx) {
        try {
          const mjml = ctx.getMjml();
          console.debug('from grapesJS\n\n', mjml);
          if (typeof mjml === 'string' && mjml.trim()) {
            pendingCodeSourceRef.current = mjml;
          }
        } catch {
          // If serialization fails, fall through so the code editor keeps its own
          // last source instead of blanking.
        }
      }
      storeEditorMode('code');
      runViewTransition(() => setMode('code'));
      return;
    }

    // Entering basic mode: feed the code editor's current source back into
    // GrapesJS so the visual canvas reflects the edited MJML.
    if (codeHandleRef.current && ctx) {
      const source = codeHandleRef.current.getSource();
      console.debug('from codemirror\n\n', source);
      ctx.loadMjml(source);
      editor?.refresh();
    }
    storeEditorMode('basic');
    runViewTransition(() => setMode('basic'));
  };

  const handleSave = async () => {
    const editor = instanceRef.current;
    if (!editor) return;
    setSaving(true);
    setStatus('');
    try {
      const content = editor.getHtml();
      if (templateId) {
        await updateTemplate(templateId, { content });
        setStatus(`Saved template #${templateId}`);
      } else {
        const created = await createTemplate({ name: templateName || 'Untitled', content });
        setStatus(`Created template #${created.id}`);
      }
      onSaved?.();
    } catch (err) {
      setStatus(`Error: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorContext.Provider
      value={{
        templateId,
        templateName,
        initialValue,
        onSaved,
        canvasRef,
        mainRef,
        leftHandleRef,
        rightHandleRef,
        isLoaded,
        saving,
        status,
        tab,
        device,
        mode,
        setTab,
        handleDevice,
        handleSave,
        handleMode,
        registerCodeHandle,
        takePendingCodeSource,
      }}
    >
      {children}
    </EditorContext.Provider>
  );
}
