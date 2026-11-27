import { useEditor } from './EditorContext';
import { EditorToolbar } from './EditorToolbar';

// Host container the GrapesJS iframe/editor mounts into. Rendered by the
// EditorProvider via the shared canvasRef so init never races the component.
export function Canvas() {
  const { canvasRef } = useEditor();
  return (
    <div className="gjs-canvas">
      <EditorToolbar />
      <div id="gjs-canvas" ref={canvasRef} className="gjs-canvas-inner" />
    </div>
  );
}
