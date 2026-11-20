declare module 'grapesjs' {
  export interface EditorOptions {
    container?: string | HTMLElement;
    height?: string | number;
    width?: string | number;
    storageManager?: any;
    plugins?: string[];
    pluginsOpts?: any;
    canvas?: any;
    fromElement?: boolean;
  }

  export interface Editor {
    getHtml(): string;
    getCss(): string;
    setComponents(components: string): void;
    on(event: string, callback: Function): void;
    Panes: {
      get(id: string): any;
    };
  }

  export function init(options: EditorOptions): Editor;
}

declare module 'grapesjs/dist/css/grapes.min.css' {
  const content: any;
  export default content;
}

declare module 'grapesjs-preset-webpage' {
  const content: any;
  export default content;
}

declare module 'grapesjs-mjml' {
  const content: any;
  export default content;
}
