'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import pluginWebpage from 'grapesjs-preset-webpage';
import pluginMjml from 'grapesjs-mjml';
import pluginProsemirror from 'grapesjs-prosemirror';
import { createTemplate, updateTemplate } from '@/lib/api';
import { SAMPLE_MJML } from '../../../packages/mjml-code-editor/src/sample';
import { DEVICES, STYLES_MOUNT, TRAITS_MOUNT } from './constants';
import type { Device, GjsInstance, GjsPanel, GrapesJSEditorProps, Tab } from './types';
import { usePanelResizer } from './usePanelResizer';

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
  setTab: (tab: Tab) => void;
  handleDevice: (device: Device) => void;
  handleSave: () => void;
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

  useEffect(() => {
    if (!canvasRef.current || instanceRef.current) return;

    const editor = grapesjs.init({
      container: canvasRef.current,
      height: '100%',
      storageManager: false,
      showOffsets: false,
      panels: { defaults: [] },
      deviceManager: { devices: DEVICES },
      plugins: [pluginWebpage, pluginMjml, pluginProsemirror],
      blockManager: { appendTo: '#gjs-blocks' },
      layerManager: { appendTo: '#gjs-layers' },
      styleManager: { appendTo: `#${STYLES_MOUNT}` },
      traitManager: { appendTo: `#${TRAITS_MOUNT}` },
      fromElement: true,
    }) as unknown as GjsInstance;

    clearBuiltInPanels(editor);

    // Ensure the canvas starts on desktop (explicit so it doesn't depend on DEVICES order).
    editor.DeviceManager.select('desktop');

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
        setTab,
        handleDevice,
        handleSave,
      }}
    >
      {children}
    </EditorContext.Provider>
  );
}
