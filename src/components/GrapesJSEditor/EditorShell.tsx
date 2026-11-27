import { useTranslations } from '@/i18n';
import { useEditor } from './EditorContext';
import { Canvas } from './Canvas';
import { CodeEditorPanel } from './CodeEditorPanel';
import { EmailSettings } from './EmailSettings';
import { LeftPanel } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { Resizer } from './Resizer';
import { TopBar } from './TopBar';

// Pure layout composition. All state lives in EditorProvider; the shell just
// arranges the top bar, resizable three-column grid, and loading note.
export function EditorShell() {
  const t = useTranslations('common');
  const editorT = useTranslations('editor');
  const { isLoaded, mainRef, leftHandleRef, rightHandleRef, mode, showSettings } = useEditor();
  return (
    <div className="editor">
      <TopBar />

      {!isLoaded && <div className="centered-note">{t('loadingEditor')}</div>}
      {showSettings && <EmailSettings />}

      {/* The GrapesJS grid stays mounted (so the canvas iframe is never torn
 down) but is hidden while the code editor is active. Entering basic mode
 calls editor.refresh() in the provider to relayout the live instance. */}
      <div className="main" ref={mainRef} hidden={mode === 'code' || showSettings}>
        <LeftPanel />
        <Resizer
          handleRef={leftHandleRef}
          label={editorT('resizeStructurePanel')}
          extraClassName="vt-resizer-left"
        />
        <Canvas />
        <Resizer handleRef={rightHandleRef} label={editorT('resizeInspectorPanel')} />
        <RightPanel />
      </div>

      {mode === 'code' && (
        <div className="code-editor-container" hidden={showSettings}>
          <CodeEditorPanel />
        </div>
      )}
    </div>
  );
}
