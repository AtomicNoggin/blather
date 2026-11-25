import { createContext, useContext, useEffect, useRef, useState } from 'react';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import pluginWebpage from 'grapesjs-preset-webpage';
import pluginMjml from 'grapesjs-mjml';
import pluginProsemirror from 'grapesjs-prosemirror';
import { createTemplate, updateTemplate } from '@/lib/api';
import { SAMPLE_MJML } from '../../../packages/mjml-code-editor/src/sample';
import { DEVICES, STYLES_MOUNT, TRAITS_MOUNT } from './constants';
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

// Command registered by grapesjs-mjml (grapesjs-mjml/src/commands/index.ts:
// cmdGetMjml) that returns the current document serialized back to MJML.
const MJML_CODE_CMD = 'mjml-code';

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
  takePendingCodeSource: () => string | null;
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

  const canvasRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<GjsInstance | null>(null);
  const refreshEditor = () => instanceRef.current?.refresh();
  const { mainRef, leftHandleRef, rightHandleRef } = usePanelResizer(220, 288, refreshEditor);

  const [isLoaded, setIsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState<Tab>('blocks');
  const [device, setDevice] = useState<Device>('desktop');
  const [mode, setMode] = useState<EditorMode>('basic');

  // Imperative bridge to the code editor's controller, registered by
  // CodeEditorPanel while it is mounted. Null while in basic mode.
  const codeHandleRef = useRef<CodeEditorHandle | null>(null);
  // MJML captured from the basic editor when leaving it, consumed by
  // CodeEditorPanel on its next mount so it seeds from the freshest source.
  const pendingCodeSourceRef = useRef<string | null>(null);

  const registerCodeHandle = (handle: CodeEditorHandle | null) => {
    codeHandleRef.current = handle;
  };

  const takePendingCodeSource = () => {
    const value = pendingCodeSourceRef.current;
    pendingCodeSourceRef.current = null;
    return value;
  };

  useEffect(() => {
    if (!canvasRef.current || instanceRef.current) return;

    const editor = grapesjs.init({
      container: canvasRef.current,
      height: '100%',
      storageManager: false,
      showOffsets: false,
      panels: { defaults: [] },
      deviceManager: { devices: DEVICES },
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
    }) as unknown as GjsInstance;
    clearBuiltInPanels(editor);
    // Ensure the canvas starts on desktop (explicit so it doesn't depend on DEVICES order).
    editor.DeviceManager.select('desktop');
    /* editor.on('load', () => {
      const mjmlComponent = editor.getWrapper().findType('mjml')[0];
      if (mjmlComponent) {
        editor.Layers.setRoot(mjmlComponent);
        console.log('set root', mjmlComponent);
      }
    }); */
    instanceRef.current = editor;
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    const editor = instanceRef.current;
    const source = initialValue ?? SAMPLE_MJML;
    if (editor && typeof source === 'string') {
      editor.setComponents(source);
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
  // mjml-code command and stage it for the code editor. Leaving code: push
  // the typed source back into GrapesJS with setComponents and refresh the
  // canvas.
  const handleMode = (next: EditorMode) => {
    if (next === mode) return;
    const editor = instanceRef.current;

    if (next === 'code') {
      if (editor) {
        try {
          const mjml = editor.Commands.run(MJML_CODE_CMD);
          if (typeof mjml === 'string' && mjml.trim()) {
            pendingCodeSourceRef.current = mjml;
          }
        } catch {
          // If serialization fails, fall through so the code editor keeps its own
          // last source instead of blanking.
        }
      }
      runViewTransition(() => setMode('code'));
      return;
    }

    // Entering basic mode: feed the code editor's current source back into
    // GrapesJS so the visual canvas reflects the edited MJML.
    if (codeHandleRef.current && editor) {
      const source = codeHandleRef.current.getSource();
      editor.setComponents(source);
      editor.refresh();
    }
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
