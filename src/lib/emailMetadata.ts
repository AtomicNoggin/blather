import { DomUtils, parseDocument, Parser } from 'htmlparser2';
import { emailDirection } from './emailLocales.ts';
import type { EmailSettings } from './offlineEmails';

type Element = Parameters<typeof DomUtils.getAttributeValue>[0];
type MetadataSettings = Pick<EmailSettings, 'title' | 'summary' | 'summaryImage'>;
type Edit = { start: number; end: number; text: string };

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;');
}

function range(element: Element): [number, number] {
  if (element.startIndex === null || element.endIndex === null) {
    throw new Error('MJML source locations are unavailable');
  }
  return [element.startIndex, element.endIndex + 1];
}

function openingEnd(source: string, start: number): number {
  let quote = '';
  for (let i = start; i < source.length; i++) {
    const character = source[i];
    if (quote) {
      if (character === quote) quote = '';
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      return i + 1;
    }
  }
  throw new Error('An MJML opening tag is incomplete');
}

function closingStart(source: string, element: Element): number | null {
  const [start, end] = range(element);
  const markup = source.slice(start, end);
  const match = markup.match(new RegExp(`</${element.name}\\s*>$`, 'i'));
  if (match) return end - match[0].length;
  if (/\/\s*>$/.test(markup) && openingEnd(source, start) === end) return null;
  throw new Error(`The <${element.name}> tag is incomplete`);
}

function applyEdits(source: string, edits: Edit[]): string {
  return edits
    .sort((a, b) => b.start - a.start || b.end - a.end)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), source);
}

function metaTag(attributes: Record<string, string>): string {
  return `<meta ${Object.entries(attributes)
    .map(([name, value]) => `${name}="${escapeAttribute(value)}"`)
    .join(' ')}>`;
}

export function updateEmailLocale(source: string, locale: string): string {
  const direction = locale ? emailDirection(locale) : undefined;
  const document = parseDocument(source, { withStartIndices: true, withEndIndices: true });
  const roots = document.children.filter(DomUtils.isTag).filter(node => node.name === 'mjml');
  if (roots.length !== 1) throw new Error('Expected one complete <mjml> document');
  const root = roots[0];
  if (closingStart(source, root) === null) throw new Error('The <mjml> document is empty');

  const [start] = range(root);
  const end = openingEnd(source, start);
  const opening = source.slice(start, end);
  const replacements: Record<string, string | null> = { lang: locale || null };
  if (!locale) replacements.dir = null;
  else if (direction) replacements.dir = direction;
  const edits: Edit[] = [];
  const seen = new Set<string>();
  const parser = new Parser({
    onattribute(name) {
      if (!Object.hasOwn(replacements, name)) return;
      const attributeStart = parser.startIndex;
      const match = opening
        .slice(attributeStart)
        .match(/^[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/);
      if (!match) throw new Error('Could not read MJML root attribute');
      const value = replacements[name];
      edits.push({
        start:
          value === null && /\s/.test(opening[attributeStart - 1])
            ? attributeStart - 1
            : attributeStart,
        end: attributeStart + match[0].length,
        text: value === null || seen.has(name) ? '' : `${name}="${escapeAttribute(value)}"`,
      });
      seen.add(name);
    },
  });
  parser.end(opening);
  const missing = Object.entries(replacements)
    .flatMap(([name, value]) =>
      !seen.has(name) && value !== null ? [` ${name}="${escapeAttribute(value)}"`] : []
    )
    .join('');
  edits.push({ start: opening.length - 1, end: opening.length - 1, text: missing });
  return source.slice(0, start) + applyEdits(opening, edits) + source.slice(end);
}

export function updateEmailMetadata(source: string, settings: MetadataSettings): string {
  const document = parseDocument(source, {
    withStartIndices: true,
    withEndIndices: true,
    recognizeSelfClosing: true,
  });
  const roots = document.children.filter(DomUtils.isTag).filter(node => node.name === 'mjml');
  if (roots.length !== 1) throw new Error('Expected one complete <mjml> document');
  const root = roots[0];
  if (closingStart(source, root) === null) throw new Error('The <mjml> document is empty');

  const metadata = [
    { attribute: 'property', key: 'og:type', value: 'website' },
    { attribute: 'property', key: 'og:title', value: settings.title },
    { attribute: 'property', key: 'og:description', value: settings.summary },
    { attribute: 'property', key: 'og:image', value: settings.summaryImage },
    { attribute: 'name', key: 'twitter:card', value: 'summary' },
    { attribute: 'name', key: 'twitter:title', value: settings.title },
    { attribute: 'name', key: 'twitter:description', value: settings.summary },
    { attribute: 'name', key: 'twitter:image', value: settings.summaryImage },
  ];
  const renderMeta = (item: (typeof metadata)[number]) =>
    metaTag({ [item.attribute]: item.key, content: item.value });
  const renderRaw = () =>
    `<mj-raw>\n${metadata
      .map(
        item =>
          `${item.key === 'twitter:card' ? '<!-- Twitter / X Summary Card -->\n' : ''}${renderMeta(item)}`
      )
      .join('\n')}\n</mj-raw>`;
  const title = `<mj-title>${escapeText(settings.title)}</mj-title>`;
  const preview = `<mj-preview>${escapeText(settings.summary)}</mj-preview>`;
  const heads = root.children.filter(DomUtils.isTag).filter(node => node.name === 'mj-head');
  if (heads.length > 1) throw new Error('The document has multiple <mj-head> tags');
  if (!heads.length) {
    const [start] = range(root);
    const insert = openingEnd(source, start);
    return applyEdits(source, [
      {
        start: insert,
        end: insert,
        text: `\n<mj-head>\n${title}\n${preview}\n${renderRaw()}\n</mj-head>`,
      },
    ]);
  }

  const head = heads[0];
  const headClose = closingStart(source, head);
  if (headClose === null) {
    const [start, end] = range(head);
    const opening = source.slice(start, end).replace(/\/\s*>$/, '>');
    return applyEdits(source, [
      { start, end, text: `${opening}\n${title}\n${preview}\n${renderRaw()}\n</mj-head>` },
    ]);
  }

  const edits: Edit[] = [];
  const missingHead: string[] = [];
  const children = head.children.filter(DomUtils.isTag);
  for (const [name, markup] of [
    ['mj-title', title],
    ['mj-preview', preview],
  ] as const) {
    const matches = children.filter(node => node.name === name);
    if (!matches.length) missingHead.push(markup);
    matches.forEach((element, index) => {
      closingStart(source, element);
      const [start, end] = range(element);
      edits.push({ start, end, text: index === 0 ? markup : '' });
    });
  }

  const raws = children.filter(node => node.name === 'mj-raw');
  const seen = new Set<string>();
  for (const raw of raws) {
    closingStart(source, raw);
    for (const node of raw.children.filter(DomUtils.isTag)) {
      if (node.name !== 'meta') continue;
      const item = metadata.find(
        entry => node.attribs[entry.attribute]?.toLowerCase() === entry.key
      );
      if (!item) continue;
      const [start, end] = range(node);
      edits.push({
        start,
        end,
        text: seen.has(item.key) ? '' : metaTag({ ...node.attribs, content: item.value }),
      });
      seen.add(item.key);
    }
  }
  const missingMeta = metadata.filter(item => !seen.has(item.key));
  if (!raws.length) {
    missingHead.push(renderRaw());
  } else if (missingMeta.length) {
    const raw = raws[0];
    const close = closingStart(source, raw);
    const addition = `\n${missingMeta.map(renderMeta).join('\n')}\n`;
    if (close === null) {
      const [start, end] = range(raw);
      const opening = source.slice(start, end).replace(/\/\s*>$/, '>');
      edits.push({ start, end, text: `${opening}${addition}</mj-raw>` });
    } else {
      edits.push({ start: close, end: close, text: addition });
    }
  }
  if (missingHead.length) {
    edits.push({ start: headClose, end: headClose, text: `\n${missingHead.join('\n')}\n` });
  }
  return applyEdits(source, edits);
}
