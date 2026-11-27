import { htmlLanguage } from '@codemirror/lang-html';
import {
  Annotation,
  EditorState,
  RangeSetBuilder,
  StateField,
  type Extension,
} from '@codemirror/state';
import { Decoration, EditorView, GutterMarker, lineNumberMarkers } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';

type LockedRange = { from: number; to: number; tag: string };

const parser = htmlLanguage.parser.configure({ dialect: 'selfClosing' });
const lockedTags = new Set(['mj-title', 'mj-preview', 'mj-raw']);
export const formatLockedHead = Annotation.define<boolean>();

function tagName(source: string, node: SyntaxNode | null): string | undefined {
  if (node?.name !== 'Element') return undefined;
  const tag = node.getChild('OpenTag') ?? node.getChild('SelfClosingTag');
  const name = tag?.getChild('TagName');
  return name ? source.slice(name.from, name.to).toLowerCase() : undefined;
}

export function lockedHeadRanges(source: string): LockedRange[] {
  const ranges: LockedRange[] = [];
  parser.parse(source).iterate({
    enter(node) {
      if (node.name !== 'Element') return;
      const tag = tagName(source, node.node);
      if (tag && lockedTags.has(tag) && tagName(source, node.node.parent) === 'mj-head') {
        ranges.push({ from: node.from, to: node.to, tag });
        return false;
      }
    },
  });
  return ranges;
}

function formatTokens(source: string, tag: string): string[] | null {
  const tree = parser.parse(source);
  const root = tree.topNode.getChild('Element');
  if (!root || root.from !== 0 || root.to !== source.length || tagName(source, root) !== tag) {
    return null;
  }
  let metadataOnly = tag === 'mj-raw';
  for (let node = root.firstChild; node; node = node.nextSibling) {
    if (
      node.name !== 'OpenTag' &&
      node.name !== 'CloseTag' &&
      node.name !== 'SelfClosingTag' &&
      node.name !== 'Comment' &&
      !(node.name === 'Text' && /^\s*$/.test(source.slice(node.from, node.to))) &&
      !(node.name === 'Element' && tagName(source, node) === 'meta')
    ) {
      metadataOnly = false;
    }
  }
  const tokens: string[] = [];
  let invalid = false;
  tree.iterate({
    enter(node) {
      if (node.type.isError) invalid = true;
      if (node.node.firstChild) return;
      const text = source.slice(node.from, node.to);
      if (metadataOnly && node.name === 'Text' && /^\s*$/.test(text)) return;
      tokens.push(JSON.stringify([node.name, text]));
    },
  });
  return invalid ? null : tokens;
}

function equivalentFormatting(original: string, formatted: string, tag: string): boolean {
  const before = formatTokens(original, tag);
  const after = formatTokens(formatted, tag);
  return before !== null && after !== null && JSON.stringify(before) === JSON.stringify(after);
}

export function preserveLockedHead(original: string, formatted: string): string {
  const before = lockedHeadRanges(original);
  const after = lockedHeadRanges(formatted);
  if (before.length !== after.length || before.some((range, i) => range.tag !== after[i].tag)) {
    throw new Error('Formatting changed the structure of locked head elements');
  }
  for (let i = after.length - 1; i >= 0; i--) {
    const oldText = original.slice(before[i].from, before[i].to);
    const newText = formatted.slice(after[i].from, after[i].to);
    if (!equivalentFormatting(oldText, newText, before[i].tag)) {
      formatted = formatted.slice(0, after[i].from) + oldText + formatted.slice(after[i].to);
    }
  }
  return formatted;
}

function isSafeHeadFormatting(original: string, formatted: string): boolean {
  const before = lockedHeadRanges(original);
  const after = lockedHeadRanges(formatted);
  return (
    before.length === after.length &&
    before.every((range, i) => {
      const oldText = original.slice(range.from, range.to);
      const newText = formatted.slice(after[i].from, after[i].to);
      return (
        range.tag === after[i].tag &&
        (oldText === newText || equivalentFormatting(oldText, newText, range.tag))
      );
    })
  );
}

export function lockHeadElements(label: string): Extension {
  const mark = Decoration.mark({ class: 'cm-locked-mjml', attributes: { title: label } });
  const gutterMarker = new (class extends GutterMarker {
    toDOM(view: EditorView) {
      const icon = view.dom.ownerDocument.createElement('i');
      icon.className = 'fa-solid fa-lock';
      icon.title = label;
      icon.setAttribute('aria-hidden', 'true');
      return icon;
    }
  })();
  const field = StateField.define<LockedRange[]>({
    create: state => lockedHeadRanges(state.doc.toString()),
    update: (ranges, transaction) =>
      transaction.docChanged ? lockedHeadRanges(transaction.state.doc.toString()) : ranges,
    provide: field => [
      EditorView.decorations.from(field, ranges =>
        Decoration.set(
          ranges.map(range => mark.range(range.from, range.to)),
          true
        )
      ),
      lineNumberMarkers.compute([field], state => {
        const builder = new RangeSetBuilder<GutterMarker>();
        let lastLine = 0;
        for (const range of state.field(field)) {
          const first = state.doc.lineAt(range.from).number;
          const last = state.doc.lineAt(range.to - 1).number;
          for (let line = Math.max(first, lastLine + 1); line <= last; line++) {
            const from = state.doc.line(line).from;
            builder.add(from, from, gutterMarker);
          }
          lastLine = Math.max(lastLine, last);
        }
        return builder.finish();
      }),
    ],
  });
  return [
    field,
    EditorState.transactionFilter.of(transaction => {
      if (!transaction.docChanged) return transaction;
      const ranges = transaction.startState.field(field);
      let blocked = false;
      transaction.changes.iterChangedRanges((from, to) => {
        if (
          ranges.some(range =>
            from === to ? from > range.from && from < range.to : from < range.to && to > range.from
          )
        ) {
          blocked = true;
        }
      });
      if (
        blocked &&
        (transaction.annotation(formatLockedHead) ||
          transaction.isUserEvent('undo') ||
          transaction.isUserEvent('redo')) &&
        isSafeHeadFormatting(transaction.startState.doc.toString(), transaction.newDoc.toString())
      ) {
        return transaction;
      }
      return blocked ? [] : transaction;
    }),
    EditorView.baseTheme({
      '.cm-locked-mjml': { backgroundColor: 'rgba(128, 128, 128, 0.25)' },
    }),
  ];
}
