import type { OfflineEmail } from '@/lib/offlineEmails';

export interface GjsPanel {
  [key: string]: unknown;
}

export interface GjsPanels {
  getPanels(): { length: number; at(i: number): GjsPanel };
  removePanel(panel: GjsPanel | string): void;
}

export interface GjsInstance {
  setComponents(html: string): void;
  getHtml(): string;
  Panels: GjsPanels;
  DeviceManager: { select(id: string): void };
  UndoManager: { undo(): void; redo(): void };
  Commands: { run(id: string): string };
  refresh(): void;
  destroy(): void;
}

export interface GrapesJSEditorProps {
  email: OfflineEmail;
  isNew: boolean;
  onExit: () => void;
}

export type Tab = 'blocks' | 'layers';
export type Device = 'desktop' | 'mobile';

/** Which editor surface is active. */
export type EditorMode = 'basic' | 'code';

/**
 * Imperative bridge to the code editor's controller. The provider stores a
 * handle to it so it can pull/push MJML source when the mode flips, without
 * owning CodeMirror itself (which only resolves inside the mjml-code-editor
 * package).
 */
export interface CodeEditorHandle {
  /** Current MJML source as typed. */
  getSource(): string;
  /** Replace the document and re-compile. */
  setSource(source: string): void;
  undo(): void;
  redo(): void;
}
