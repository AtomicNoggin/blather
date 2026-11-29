import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations, LOCALES, useLocale } from '@/i18n';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import pluginWebpage from 'grapesjs-preset-webpage';
import pluginMjml, { createEditorContext } from 'grapesjs-mjml';
import pluginProsemirror from 'grapesjs-prosemirror';
import {
  listMjmlVersions,
  loadOfflineEmail,
  saveEmailSettings,
  saveOfflineEmail,
  type EmailSettings,
  type MjmlRecord,
} from '@/lib/offlineEmails';
import { updateEmailLocale, updateEmailMetadata } from '@/lib/emailMetadata';
import { DEVICES, STYLES_MOUNT, TRAITS_MOUNT } from './constants';
import { readStoredEditorMode, storeEditorMode } from './modeSettings';
import { EmailChanges } from './emailChanges';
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
  settings: EmailSettings;
  showSettings: boolean;
  canEdit: boolean;
  versions: MjmlRecord[];
  loadingVersions: boolean;
  setSettings: (settings: EmailSettings) => void;
  openSettings: () => void;
  loadVersions: (all: boolean) => Promise<void>;
  restoreVersion: (version: number) => Promise<void>;
  setTab: (tab: Tab) => void;
  handleDevice: (device: Device) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  handleSave: (close?: boolean) => Promise<void>;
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

function applySettings(source: string, settings: EmailSettings): string {
  return updateEmailLocale(updateEmailMetadata(source, settings), settings.locale);
}

export function EditorProvider(props: GrapesJSEditorProps & { children: React.ReactNode }) {
  const { email, isNew, onExit, children } = props;
  const locale = useLocale();
  const t = useTranslations('emails');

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
  const [settings, setSettingsState] = useState<EmailSettings>(email.settings.content);
  const [showSettings, setShowSettings] = useState(isNew);
  const [canEdit, setCanEdit] = useState(!isNew);
  const [versions, setVersions] = useState<MjmlRecord[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const savedEmailRef = useRef(email);
  const settingsRef = useRef(settings);
  const savingRef = useRef(false);

  // Imperative bridge to the code editor's controller, registered by
  // CodeEditorPanel while it is mounted. Null while in basic mode.
  const codeHandleRef = useRef<CodeEditorHandle | null>(null);
  // MJML captured from the basic editor when leaving it, consumed by
  // CodeEditorPanel on its next mount so it seeds from the freshest source.
  const pendingCodeSourceRef = useRef<string>(email.mjml.content);
  const visualMetadataRef = useRef<EmailSettings | null>(null);
  const visualLocaleRef = useRef<string | null>(null);
  const changesRef = useRef(new EmailChanges(isNew, email.settings.content));

  const registerCodeHandle = (handle: CodeEditorHandle | null) => {
    codeHandleRef.current = handle;
    if (handle) changesRef.current.setBaseline('code', handle.getSource());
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
    // Head-only components have no canvas output; default text corrupts imports.
    for (const type of ['mj-title', 'mj-preview']) {
      editor.Components.addType(type, {
        model: { defaults: { content: '' } },
        view: { attributes: { style: 'display: none;' }, getTemplateFromMjml: () => '' },
      });
    }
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
    return () => {
      gjs.destroy();
      instanceRef.current = null;
      editorCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ctx = editorCtxRef.current;
    const source = email.mjml.content;
    if (ctx && typeof source === 'string') {
      ctx.loadMjml(source);
      changesRef.current.setBaseline('basic', ctx.getMjml());
    }
  }, [email.mjml.content, isLoaded]);

  useEffect(() => {
    if (!showSettings && mode === 'basic') instanceRef.current?.refresh();
  }, [showSettings, mode]);

  const handleDevice = (next: Device) => {
    setDevice(next);
    instanceRef.current?.DeviceManager.select(next);
  };

  const currentSource = (currentMode: EditorMode): string => {
    if (currentMode === 'code') {
      return codeHandleRef.current?.getSource() ?? pendingCodeSourceRef.current;
    }
    const ctx = editorCtxRef.current;
    if (!ctx) throw new Error('Editor is not ready');
    const source = ctx.getMjml();
    const withMetadata = visualMetadataRef.current
      ? updateEmailMetadata(source, visualMetadataRef.current)
      : source;
    return visualLocaleRef.current !== null
      ? updateEmailLocale(withMetadata, visualLocaleRef.current)
      : withMetadata;
  };

  const setSettings = (next: EmailSettings) => {
    if (savingRef.current) return;
    const metadataChanged =
      next.title !== settings.title ||
      next.summary !== settings.summary ||
      next.summaryImage !== settings.summaryImage;
    const localeChanged = next.locale !== settings.locale;
    if (metadataChanged || localeChanged) {
      try {
        let source = currentSource(mode);
        if (metadataChanged) source = updateEmailMetadata(source, next);
        if (localeChanged) source = updateEmailLocale(source, next.locale);
        if (mode === 'code') {
          if (codeHandleRef.current) codeHandleRef.current.setSource(source);
          else pendingCodeSourceRef.current = source;
        } else {
          if (metadataChanged) visualMetadataRef.current = next;
          if (localeChanged) visualLocaleRef.current = next.locale;
        }
        setStatus('');
      } catch (err) {
        setStatus(
          t('metadataError', { message: err instanceof Error ? err.message : String(err) })
        );
        return;
      }
    }
    settingsRef.current = next;
    setSettingsState(next);
  };

  const handleExit = () => {
    try {
      const source = isLoaded ? currentSource(mode) : undefined;
      const changed = changesRef.current.hasChanges(settings, mode, source);
      if (changed && !window.confirm(t('confirmLeave'))) return;
      onExit();
    } catch (err) {
      setStatus(
        t('checkChangesError', { message: err instanceof Error ? err.message : String(err) })
      );
    }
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
    if (!canEdit || saving || loadingVersions || !isLoaded) return;
    if (next === mode) {
      setShowSettings(false);
      return;
    }
    const editor = instanceRef.current;
    const ctx = editorCtxRef.current;

    try {
      if (!editor || !ctx) throw new Error('Editor is not ready');
      changesRef.current.switchMode(mode, currentSource(mode));
      if (next === 'code') {
        pendingCodeSourceRef.current = currentSource('basic');
      } else {
        const source = currentSource('code');
        ctx.loadMjml(source);
        visualMetadataRef.current = null;
        visualLocaleRef.current = null;
        changesRef.current.setBaseline('basic', ctx.getMjml());
        editor.refresh();
      }
      storeEditorMode(next);
      runViewTransition(() => {
        setMode(next);
        setShowSettings(false);
      });
    } catch (err) {
      setStatus(
        t('checkChangesError', { message: err instanceof Error ? err.message : String(err) })
      );
    }
  };

  const loadVersions = async (all: boolean) => {
    setLoadingVersions(true);
    setVersions([]);
    try {
      const records = await listMjmlVersions(email.settings.assetId, all ? undefined : 6);
      setVersions(records.slice(1));
      setStatus('');
    } catch (err) {
      setStatus(t('error', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      setLoadingVersions(false);
    }
  };

  const restoreVersion = async (version: number) => {
    if (savingRef.current) return;
    setLoadingVersions(true);
    try {
      const historical = await loadOfflineEmail(email.settings.assetId, version);
      if (!window.confirm(t('confirmRestore'))) return;
      if (mode === 'code') {
        if (codeHandleRef.current) codeHandleRef.current.setSource(historical.mjml.content);
        else pendingCodeSourceRef.current = historical.mjml.content;
      } else {
        const ctx = editorCtxRef.current;
        if (!ctx) throw new Error('Editor is not ready');
        ctx.loadMjml(historical.mjml.content);
        visualMetadataRef.current = null;
        visualLocaleRef.current = null;
        instanceRef.current?.refresh();
      }
      setStatus(t('versionRestored'));
    } catch (err) {
      setStatus(t('error', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleSave = async (close = false) => {
    const ctx = editorCtxRef.current;
    if (!ctx || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setStatus('');
    try {
      const savedSettings = { ...settings };
      const current = currentSource(mode);
      const content = showSettings
        ? applySettings(current, savedSettings)
        : updateEmailLocale(current, savedSettings.locale);
      if (mode === 'code') {
        if (content !== current) {
          if (codeHandleRef.current) codeHandleRef.current.setSource(content);
          else pendingCodeSourceRef.current = content;
        }
      } else {
        if (showSettings) visualMetadataRef.current = savedSettings;
        visualLocaleRef.current = savedSettings.locale;
      }
      const wasNew = savedEmailRef.current.mjml.version === 0;
      const draft = {
        settings: { ...savedEmailRef.current.settings, content: savedSettings },
        mjml: { ...savedEmailRef.current.mjml, content },
      };
      const saved = showSettings
        ? await saveEmailSettings(draft, source => applySettings(source, savedSettings))
        : await saveOfflineEmail(draft);
      savedEmailRef.current = saved;
      if (showSettings && !wasNew) {
        changesRef.current.markSettingsSaved(savedSettings, source =>
          applySettings(source, savedSettings)
        );
      } else {
        changesRef.current.markSaved(mode, content, savedSettings);
      }
      setCanEdit(true);
      const hasUnsavedChanges = changesRef.current.hasChanges(
        settingsRef.current,
        mode,
        currentSource(mode)
      );
      if (close) {
        if (!hasUnsavedChanges || (showSettings && window.confirm(t('confirmLeave')))) {
          onExit();
        } else {
          setStatus(t('changesDuringSave'));
        }
      } else {
        if (showSettings) setShowSettings(false);
        setStatus(t('saved'));
      }
    } catch (err) {
      setStatus(t('error', { message: err instanceof Error ? err.message : String(err) }));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <EditorContext.Provider
      value={{
        email,
        isNew,
        onExit: handleExit,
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
        settings,
        showSettings,
        canEdit,
        versions,
        loadingVersions,
        setSettings,
        openSettings: () => setShowSettings(true),
        loadVersions,
        restoreVersion,
        setTab,
        handleDevice,
        handleUndo: () => {
          if (mode === 'code') codeHandleRef.current?.undo();
          else instanceRef.current?.UndoManager.undo();
        },
        handleRedo: () => {
          if (mode === 'code') codeHandleRef.current?.redo();
          else instanceRef.current?.UndoManager.redo();
        },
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
