/**
 * Minimal CodeMirror host bridging the headless controller to a DOM node.
 *
 * This lives INSIDE the mjml-code-editor package so that direct
 * `codemirror` / `@codemirror/*` / theme imports resolve against this
 * package's own node_modules (blather's root deps do not include them).
 * The React wrapper in blather/src only imports *this* module and the
 * controller via relative paths, never `codemirror` itself.
 */

import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { syntaxHighlighting } from '@codemirror/language';
import { indentWithTab } from '@codemirror/commands';
import { oneDark } from '@codemirror/theme-one-dark';

import { mjmlLanguage, mjmlHighlightStyle } from '../language/index';

export interface CodeMirrorHost {
  getValue(): string;
  setValue(value: string): void;
  focus(): void;
  destroy(): void;
}

export interface CreateCodeMirrorOptions {
  parent: HTMLElement;
  initialDoc?: string;
  /** Called on every document change with the new full source. */
  onChange?: (doc: string) => void;
}

export function createCodeMirrorHost(options: CreateCodeMirrorOptions): CodeMirrorHost {
  const { parent, initialDoc = '', onChange } = options;

  const updateListener = EditorView.updateListener.of(update => {
    if (update.docChanged && onChange) onChange(update.state.doc.toString());
  });

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: initialDoc,
      extensions: [
        basicSetup,
        oneDark,
        syntaxHighlighting(mjmlHighlightStyle),
        mjmlLanguage,
        keymap.of([indentWithTab]),
        EditorView.lineWrapping,
        updateListener,
      ],
    }),
  });

  return {
    getValue: () => view.state.doc.toString(),
    setValue: value =>
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } }),
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
