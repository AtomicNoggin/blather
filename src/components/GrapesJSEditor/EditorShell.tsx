import { useEditor } from './EditorContext';
import { Canvas } from './Canvas';
import { LeftPanel } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { Resizer } from './Resizer';
import { TopBar } from './TopBar';

// Pure layout composition. All state lives in EditorProvider; the shell just
// arranges the top bar, resizable three-column grid, and loading note.
export function EditorShell() {
  const { isLoaded, mainRef, leftHandleRef, rightHandleRef } = useEditor();
  return (
    <div className="gjs-editor">
      <TopBar />

      {!isLoaded && <div className="centered-note">Loading editor…</div>}

      <div className="gjs-main" ref={mainRef}>
        <LeftPanel />
        <Resizer handleRef={leftHandleRef} label="Resize structure panel" />
        <Canvas />
        <Resizer handleRef={rightHandleRef} label="Resize inspector panel" />
        <RightPanel />
      </div>
    </div>
  );
}
