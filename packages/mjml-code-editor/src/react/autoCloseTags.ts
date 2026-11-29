/**
 * Self-contained CodeMirror 6 auto-close extension for StreamLanguage
 * XML/HTML-shaped grammars (the MJML language defined in../language/mjml.ts is one).
 *
 * It is deliberately decoupled from the grammar: it reasons over the raw
 * document text with a small tag-stack scanner rather than the parse tree,
 * so it works for any `<tag>... </tag>` language regardless of which stream
 * tokenizer highlights it.
 *
 * Behaviours
 * ----------
 * - Auto-close on `>`: typing `>` after `<tag...>` inserts `</tag>` and
 * drops the caret between the pair: `<tag>|</tag>`. Attributes and
 * multi-line opening tags are supported.
 * - Nearest open-parent on `</`: typing `/` immediately after `<` closes
 * the nearest unclosed ancestor found by walking a tag stack backwards:
 * `</parent>|`.
 * - Comment-aware: completed (`<!--... -->`) and unclosed (`<!--...`)
 * comments are stripped before scanning, so commented-out tags never
 * pollute the stack and typing inside a comment never auto-closes.
 * - Void & self-closing: `<tag/>` and configured void tags (e.g. `br`)
 * neither auto-close nor act as parent containers.
 */

import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/** Options accepted by {@link autoCloseTags}. */
export interface AutoCloseTagsOptions {
  /**
   * Lower-cased tag names treated as void elements: they auto-close to a
   * bare `>` and are never pushed onto the parent stack.
   */
  voidTags?: ReadonlySet<string>;
  /**
   * How many characters before the cursor to inspect when scanning. Bounds
   * the worst-case cost of the backward walk on very large documents.
   * Defaults to 10000.
   */
  scanLimit?: number;
}

/**
 * Default void set: lower-cased HTML void tags (still valid inside MJML
 * raw/ending-tag content) plus the child-less MJML leaf components.
 */
export const DEFAULT_VOID_TAGS: ReadonlySet<string> = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
  // MJML leaf components: render themselves without children, so they
  // neither auto-close nor occupy a parent slot on the tag stack.
  'mj-divider',
  'mj-image',
  'mj-spacer',
]);

/** Matches a single complete `<open>` / `</close>` / `<self/>` tag. */
const TAG_RE = /<\/?([a-zA-Z][\w.:-]*)(?:\s[^<>]*?)?\/?>/g;

/** Matches a complete tag name whose `>` sits exactly at the cursor end. */
const OPEN_AT_CARET_RE = /<([a-zA-Z][\w.:-]*)(?:\s[^<>]*?)?$/;

/**
 * Remove HTML comments from `text`. Completed comments vanish; a comment
 * still open at the end (no `-->`) removes everything from `<!--` onward,
 * which is exactly the "cursor is inside a comment" situation.
 */
export function stripComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '').replace(/<!--[\s\S]*$/, '');
}

/**
 * Walk a comment-stripped slice with a stack of currently-open tags and
 * return the innermost (last) one still unclosed, or `null` when balanced.
 * Self-closing (`<x/>`) and void tags are recognized but never pushed.
 */
export function nearestOpenTag(text: string, voidTags: ReadonlySet<string>): string | null {
  const stack: string[] = [];
  const stripped = stripComments(text);
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TAG_RE.exec(stripped)) !== null) {
    const full = m[0];
    const name = m[1];
    if (full.startsWith('</')) {
      // Pop the matching ancestor if it is open; tolerate stray closers.
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].toLowerCase() === name.toLowerCase()) {
          stack.length = i;
          break;
        }
      }
    } else if (!full.endsWith('/>') && !voidTags.has(name.toLowerCase())) {
      stack.push(name);
    }
  }
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

/**
 * Build the auto-close `inputHandler` extension. See the file header for the
 * behaviours it implements.
 */
export function autoCloseTags(
  options: AutoCloseTagsOptions = {}
): ReturnType<typeof EditorView.inputHandler.of> {
  const voidTags = options.voidTags ?? DEFAULT_VOID_TAGS;
  const scanLimit = options.scanLimit ?? 10_000;

  return EditorView.inputHandler.of((view, from, to, text) => {
    if (text.length !== 1) return false;

    const { state } = view;
    // Only fire on a collapsed selection at the caret (a normal insertion).
    if (from !== to) return false;

    const sliceStart = Math.max(0, from - scanLimit);
    const rawBefore = state.doc.sliceString(sliceStart, from);
    const before = stripComments(rawBefore);

    // ---- Trigger A: `>` completes a just-typed opening tag --------------
    if (text === '>') {
      // A trailing `/` means a self-closing `<x/>` we are finishing; leave it.
      if (before.endsWith('/')) return false;
      const m = OPEN_AT_CARET_RE.exec(before);
      if (!m) return false;
      const tag = m[1];
      if (voidTags.has(tag.toLowerCase())) return false;
      const closing = `</${tag}>`;
      view.dispatch({
        changes: { from, to, insert: `>${closing}` },
        selection: EditorSelection.cursor(from + 1),
        userEvent: 'input.type',
      });
      return true;
    }

    // ---- Trigger B: `/` right after `<` closes the nearest open parent ---
    if (text === '/') {
      // The `<` must be the character just before the caret...
      if (state.doc.sliceString(Math.max(0, from - 1), from) !== '<') return false;
      //... and that `<` must not itself sit inside a comment (stripping would
      // have removed it, so the cleaned slice would no longer end with `<`).
      if (!before.endsWith('<')) return false;

      const open = nearestOpenTag(state.doc.sliceString(sliceStart, from - 1), voidTags);
      if (!open) return false;
      const completion = `/${open}>`;
      view.dispatch({
        changes: { from, to, insert: completion },
        selection: EditorSelection.cursor(from + completion.length),
        userEvent: 'input.type',
      });
      return true;
    }

    return false;
  });
}
