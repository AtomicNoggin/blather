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

// Make any CodeMirror instance fill the height its parent gives it and own
// its scrolling. This is the recommended way to drop an editor into a
// fixed-size container (the.cm-editor root is sized to 100% and the.cm-
// scroller inside it scrolls). Applied here so callers never depend on
// external CSS reaching CodeMirror's internal DOM.
const fillHeightTheme = EditorView.theme({
  '&': { height: '100%' },
  '.cm-scroller': { overflow: 'auto' },
  '.cm-content': { minHeight: '0' },
});
import { EditorState, Transaction, type Extension } from '@codemirror/state';
import { syntaxHighlighting } from '@codemirror/language';
import { indentWithTab, redo, undo } from '@codemirror/commands';
import { oneDark } from '@codemirror/theme-one-dark';

import { html } from '@codemirror/lang-html';

import { mjmlLanguage, mjmlHighlightStyle } from '../language/index';
import { formatLockedHead } from './lockedHead';
import { autoCloseTags, type AutoCloseTagsOptions } from './autoCloseTags';

export interface CodeMirrorHost {
  getValue(): string;
  setValue(value: string): void;
  setFormattedValue(value: string): void;
  undo(): boolean;
  redo(): boolean;
  focus(): void;
  destroy(): void;
}

export interface CreateCodeMirrorOptions {
  parent: HTMLElement;
  initialDoc?: string;
  /** Called on every document change with the new full source. */
  onChange?: (doc: string) => void;
  /**
   * Render the view as a non-editable display. Programmatic `setValue` still
   * works; only user editing/caret is suppressed. Used for the read-only
   * compiled-HTML pane.
   */
  readOnly?: boolean;
  /**
   * Syntax mode. 'mjml' (default) loads the MJML grammar + highlight; 'html'
   * loads CodeMirror's built-in HTML mode. Choose 'html' for the read-only
   * compiled-HTML view so it isn't mis-parsed as MJML.
   */
  language?: 'mjml' | 'html';
  /**
   * Enable the tag auto-close inputHandler (auto `</tag>` on `>`, nearest
   * open-parent completion on `</`, void/self-closing aware). Enabled by
   * default for editable panes and never attached to the read-only view.
   * Pass an object to override the void-tag set / scan window, or `false` to
   * disable entirely.
   */
  autoClose?: boolean | AutoCloseTagsOptions;
  extensions?: Extension;
}

export function createCodeMirrorHost(options: CreateCodeMirrorOptions): CodeMirrorHost {
  const {
    parent,
    initialDoc = '',
    onChange,
    readOnly = false,
    language = 'mjml',
    autoClose = true,
    extensions = [],
  } = options;

  const updateListener = EditorView.updateListener.of(update => {
    if (update.docChanged && onChange) onChange(update.state.doc.toString());
  });

  const languageExt =
    language === 'html' ? [html()] : [syntaxHighlighting(mjmlHighlightStyle), mjmlLanguage];

  // Auto-close only makes sense for an editable buffer; skip it entirely on
  // the read-only compiled-HTML pane.
  const autoCloseExt =
    readOnly || autoClose === false ? [] : [autoCloseTags(autoClose === true ? {} : autoClose)];

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: initialDoc,
      extensions: [
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
        basicSetup,
        oneDark,
        fillHeightTheme,
        ...languageExt,
        ...autoCloseExt,
        extensions,
        keymap.of([indentWithTab]),
        EditorView.lineWrapping,
        updateListener,
      ],
    }),
  });

  return {
    getValue: () => view.state.doc.toString(),
    setValue: value =>
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: Transaction.addToHistory.of(false),
        filter: false,
      }),
    setFormattedValue: value => {
      if (value === view.state.doc.toString()) return;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: formatLockedHead.of(true),
      });
      if (view.state.doc.toString() !== value) {
        throw new Error('Formatting would change locked head content');
      }
    },
    undo: () => undo(view),
    redo: () => redo(view),
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
