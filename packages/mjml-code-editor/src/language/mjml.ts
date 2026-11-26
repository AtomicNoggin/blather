/**
 * CodeMirror 6 language support for MJML.
 *
 * MJML is HTML-shaped (tags + attributes), so a stream tokenizer is
 * sufficient and reproduces the lightweight highlighting the live
 * editor shows. Token names returned here (tagName, attributeName,
 * string, comment, atom) line up with Lezer highlight tags via
 * `mjmlHighlightStyle` below, so a standard theme lights them up.
 *
 * Pure Language (no editor-instance coupling) so it drops into any
 * EditorState/extensions a future React wrapper builds.
 */

import { StreamLanguage, HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';
// Authoritative per-tag attribute registry, codegen'd from mjml-preset-core
// (see packages/grapesjs-mjml/scripts/genSchema.ts). Consumed from source so
// autocomplete always matches the installed MJML version; the deep subpath is
// allowed because grapesjs-mjml publishes no `exports` map, and it pulls only
// the pure-data schema (never the DOM-coupled plugin runtime).
import { getAllowedAttributes, MJML_TAG_ATTRIBUTES } from 'grapesjs-mjml/src/schema';

const TAG_NAME_RE = /[a-zA-Z][a-zA-Z0-9-]*/;
const ATTR_NAME_RE = /[a-zA-Z_:][-a-zA-Z0-9_.:]+/;

/** Minimal mutable tokenizer state tracked across a single line. */
interface MjmlState {
  inTag: boolean;
  afterName: boolean;
}

/* ------------------------------------------------------------------ */
/* Autocomplete */
/* */
/* Registered through `languageData` so the built-in autocompletion */
/* extension (part of basicSetup) finds it via */
/* state.languageDataAt("autocomplete"). No extra editor wiring */
/* or direct @codemirror/autocomplete import is required in the */
/* consumer. Mirrors the pattern in the CodeMirror autocomplete guide.*/
/* ------------------------------------------------------------------ */

const MJML_STRUCTURE_TAGS = [
  'mjml',
  'mj-body',
  'mj-head',
  'mj-attributes',
  'mj-all',
  'mj-class',
  'mj-style',
  'mj-include',
  'mj-section',
  'mj-column',
  'mj-group',
  'mj-wrapper',
];

const MJML_COMPONENT_TAGS = [
  'mj-title',
  'mj-preview',
  'mj-divider',
  'mj-image',
  'mj-social',
  'mj-social-element',
  'mj-spacer',
  'mj-text',
  'mj-button',
  'mj-navbar',
  'mj-navbar-link',
  'mj-menu',
  'mj-menu-item',
  'mj-table',
  'mj-raw',
  'mj-hero',
  'mj-accordion',
  'mj-accordion-element',
  'mj-carousel',
  'mj-carousel-image',
];

/* Structural containers want a closing pair auto-inserted. */
const CONTAINER_TAGS = new Set([
  'mjml',
  'mj-body',
  'mj-head',
  'mj-section',
  'mj-column',
  'mj-group',
  'mj-wrapper',
  'mj-attributes',
  'mj-navbar',
  'mj-menu',
  'mj-social',
  'mj-accordion',
  'mj-carousel',
]);

const ALL_TAGS = [...MJML_STRUCTURE_TAGS, ...MJML_COMPONENT_TAGS];

const COMMON_ATTRS = [
  'align',
  'background-color',
  'border-radius',
  'color',
  'css-class',
  'direction',
  'display',
  'font-family',
  'font-size',
  'font-lineheight',
  'font-style',
  'font-weight',
  'height',
  'href',
  'inner-background-color',
  'letter-spacing',
  'line-height',
  'padding',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'padding-top',
  'padding-inner',
  'rel',
  'size',
  'src',
  'srcset',
  'target',
  'text-decoration',
  'text-transform',
  'vertical-align',
  'width',
];

const HEAD_ATTRS = ['content', 'hreflang', 'media', 'name', 'title'];

function tagOptions(): any[] {
  return ALL_TAGS.map(tag => {
    const opts: any = { label: tag, type: 'keyword', boost: 1 };
    /* Structural containers: insert an open/close pair and place the
     * caret on the inner line so content can be typed immediately. The
     * leading `<` is already on screen, so the completion range covers
     * only the partial tag name; we complete with `tag>...`. */
    if (CONTAINER_TAGS.has(tag)) {
      opts.apply = (view: any, _completion: any, from: number, to: number) => {
        const open = tag + '>';
        const close = '</' + tag + '>';
        const insert = open + '\n\n' + close;
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + open.length + 1 },
        });
      };
    } else {
      opts.apply = tag + '>';
    }
    return opts;
  });
}

/* Explicit escape hatch: the de-duplicated union across every tag in the
 * codegen'd registry. Used for unknown/in-progress tags and on an explicit
 * (ctrl-space) trigger so nothing is ever lost versus the old flat list. */
const FULL_ATTR_UNION: string[] = (() => {
  const set = new Set<string>();
  for (const list of Object.values(MJML_TAG_ATTRIBUTES)) {
    for (const attr of list) set.add(attr);
  }
  /* Preserve the hand-curated structural attrs (head-only keys like
   * content/hreflang/media/name/title that the preset omits) too. */
  for (const attr of [...COMMON_ATTRS, ...HEAD_ATTRS]) set.add(attr);
  return Array.from(set).sort();
})();

/* Per-tag attribute suggestions. Legal attributes come from the authoritative
 * MJML registry via getAllowedAttributes(); unknown / partially typed tags fall
 * back to the full union. */
function attrOptions(tag: string | undefined, explicit: boolean): any[] {
  const attrs = (!explicit && tag && getAllowedAttributes(tag)) || FULL_ATTR_UNION;
  return attrs.map(label => ({ label, type: 'attribute' }));
}

function closeTagOptions(): any[] {
  return ALL_TAGS.map(tag => ({ label: tag, type: 'keyword', apply: tag + '>' }));
}
/**
 * Completion source for MJML. Three contexts:
 * < -> completing an opening tag name
 * </ -> completing a closing tag name
 * <tag -> completing an attribute name
 * Uses matchBefore + explicit per the official guide, and declares
 * validFor so the list survives incremental keystrokes (filtered
 * automatically by the built-in fuzzy matcher).
 */
function completeMjml(context: any) {
  const textBefore = context.state.sliceDoc(Math.max(0, context.pos - 40), context.pos);

  /* Closing tag: </mj-sect| */
  const closing = /<\/([\w-]*)$/.exec(textBefore);
  if (closing) {
    const partial = closing[1];
    return {
      from: context.pos - partial.length,
      options: closeTagOptions(),
      validFor: /^[\w-]*$/,
    };
  }

  /* Attribute name inside a tag: <mj-text font| */
  const inAttr = /<([\w-]+)[^<>"']*?\s+([\w-:]*)$/.exec(textBefore);
  if (inAttr) {
    const tag = inAttr[1];
    const partial = inAttr[2];

    return {
      from: context.pos - partial.length,
      options: attrOptions(tag, context.explicit),
      validFor: /^[\w:-]*$/,
    };
  }

  /* Opening tag name: <mj| (char after < is a letter, no slash) */
  const opening = /<([a-zA-Z][\w-]*)$/.exec(textBefore);
  if (opening) {
    const partial = opening[1];
    return {
      from: context.pos - partial.length,
      options: tagOptions(),
      validFor: /^[a-zA-Z][\w-]*$/,
    };
  }

  /* Bare < or explicit trigger with no context -> suggest tags. */
  if (context.explicit) {
    return { from: context.pos, options: tagOptions() };
  }

  return null;
}

export const mjmlLanguage = StreamLanguage.define<MjmlState>({
  name: 'mjml',
  startState: () => ({ inTag: false, afterName: false }),
  copyState: s => ({ inTag: s.inTag, afterName: s.afterName }),
  token(stream, state) {
    if (stream.eatSpace()) return null;

    /* Comments: <!--... --> */
    if (stream.match('<!--', false)) {
      stream.match('<!--');
      if (!stream.skipTo('-->')) stream.skipToEnd();
      else stream.match('-->');
      state.inTag = false;
      state.afterName = false;
      return 'comment';
    }

    /* Transition into a tag region. */
    if (!state.inTag) {
      if (stream.match(/<\/?/)) {
        state.inTag = true;
        state.afterName = false;
        return 'bracket';
      }
      /* Text node or entity outside of tags. */
      if (stream.match(/&[a-zA-Z0-9#]+;/)) return 'atom';
      stream.eatWhile(/[^<&]/);
      return stream.start === stream.pos ? null : 'content';
    }

    /* Inside a tag. */
    if (stream.match('/>', true) || stream.match('>', true)) {
      state.inTag = false;
      state.afterName = false;
      return 'bracket';
    }
    /* Tag name only the first time we enter. */
    if (!state.afterName && stream.match(TAG_NAME_RE)) {
      state.afterName = true;
      return 'tagName';
    }
    /* Quoted attribute value. */
    const quote = stream.peek();
    if (quote === '"' || quote === "'") {
      stream.next();
      if (!stream.skipTo(quote)) stream.skipToEnd();
      else stream.next();
      return 'string';
    }
    if (stream.eat('=')) return 'operator';
    if (stream.match(ATTR_NAME_RE)) return 'attributeName';

    stream.next();
    return null;
  },
  languageData: {
    closeBrackets: { brackets: ['(', '[', '{', '"', '<'] },
    commentTokens: { block: { open: '<!--', close: '-->' } },
    autocomplete: completeMjml,
  },
});

/**
 * Maps the tokenizer's token-name strings onto Lezer highlight tags so
 * that the playground's typical colored syntax appears.
 */
export const mjmlHighlightStyle = HighlightStyle.define([
  { tag: tags.tagName, class: 'cm-mjml-tagname' },
  { tag: tags.attributeName, class: 'cm-mjml-attr' },
  { tag: tags.string, class: 'cm-mjml-string' },
  { tag: tags.comment, class: 'cm-mjml-comment' },
  { tag: tags.atom, class: 'cm-mjml-entity' },
  { tag: tags.bracket, class: 'cm-mjml-bracket' },
  { tag: tags.operator, class: 'cm-mjml-operator' },
  { tag: tags.content, class: 'cm-mjml-text' },
]);
