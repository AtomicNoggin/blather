'use client';

import { EditorProvider } from './EditorContext';
import { EditorShell } from './EditorShell';
import type { GrapesJSEditorProps } from './types';

export type { GrapesJSEditorProps, Tab, Device } from './types';

// Public entry for @/components/GrapesJSEditor. Wraps the layout shell in the
// provider that owns the GrapesJS instance and all editor state.
export default function GrapesJSEditor(props: GrapesJSEditorProps) {
  return (
    <EditorProvider {...props}>
      <EditorShell />
    </EditorProvider>
  );
}
