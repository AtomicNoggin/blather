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
  refresh(): void;
}

export interface GrapesJSEditorProps {
  templateId?: number;
  templateName?: string;
  initialValue?: string;
  onSaved?: () => void;
}

export type Tab = 'blocks' | 'layers';
export type Device = 'desktop' | 'mobile';
