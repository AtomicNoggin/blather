import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { lineNumberMarkers } from '@codemirror/view';
import {
  lockHeadElements,
  lockedHeadRanges,
  preserveLockedHead,
  formatLockedHead,
} from '../src/react/lockedHead.ts';

const source =
  '<mjml><mj-head><mj-title>Title</mj-title><mj-preview/><mj-raw><meta name="x"></mj-raw><mj-attributes><mj-title>Nested</mj-title></mj-attributes></mj-head><mj-body><mj-raw>Body</mj-raw></mj-body></mjml>';

test('locks only complete direct head children including self-closing tags', () => {
  const ranges = lockedHeadRanges(source);
  assert.deepEqual(
    ranges.map(range => range.tag),
    ['mj-title', 'mj-preview', 'mj-raw']
  );
  assert.deepEqual(
    ranges.map(range => source.slice(range.from, range.to)),
    ['<mj-title>Title</mj-title>', '<mj-preview/>', '<mj-raw><meta name="x"></mj-raw>']
  );
});

test('blocks insertions, replacements and deletions inside locked ranges but permits adjacent edits', () => {
  const state = EditorState.create({ doc: source, extensions: lockHeadElements('Locked') });
  const title = lockedHeadRanges(source)[0];
  for (const changes of [
    { from: title.from + 1, insert: 'x' },
    { from: title.from, to: title.to, insert: 'replacement' },
    { from: title.from - 1, to: title.from + 1 },
    { from: title.to - 1, to: title.to + 1 },
  ]) {
    assert.equal(state.update({ changes }).state.doc.toString(), source);
  }
  for (const position of [title.from, title.to, source.indexOf('Nested'), source.indexOf('Body')]) {
    assert.notEqual(
      state.update({ changes: { from: position, insert: 'x' } }).state.doc.toString(),
      source
    );
  }
  assert.equal(
    state
      .update({
        changes: [
          { from: 0, insert: 'x' },
          { from: title.from + 2, insert: 'x' },
        ],
      })
      .state.doc.toString(),
    source
  );
});

test('trusted source updates can replace locked metadata and refresh protection', () => {
  const state = EditorState.create({ doc: source, extensions: lockHeadElements('Locked') });
  const updated = source.replace('Title</mj-title>', 'New title</mj-title>');
  const next = state.update({
    changes: { from: 0, to: source.length, insert: updated },
    filter: false,
  }).state;
  assert.equal(next.doc.toString(), updated);
  const pos = updated.indexOf('New title');
  assert.equal(next.update({ changes: { from: pos, insert: 'x' } }).state.doc.toString(), updated);
});

test('formatting allows safe metadata indentation but preserves meaningful locked content', () => {
  const formatted = source
    .replace('<mj-head>', '<mj-head>\n  ')
    .replace('>Title<', '> Title <')
    .replace('<mj-raw><meta name="x"></mj-raw>', '<mj-raw>\n  <meta name="x">\n</mj-raw>')
    .replace('<mj-body>', '\n<mj-body>');
  const preserved = preserveLockedHead(source, formatted);
  assert.ok(preserved.includes('<mj-title>Title</mj-title>'));
  assert.ok(preserved.includes('<mj-raw>\n  <meta name="x">\n</mj-raw>'));
  assert.ok(preserved.includes('\n<mj-body>'));
  const state = EditorState.create({ doc: source, extensions: lockHeadElements('Locked') });
  const formattedState = state.update({
    changes: { from: 0, to: source.length, insert: preserved },
    annotations: formatLockedHead.of(true),
  }).state;
  assert.equal(formattedState.doc.toString(), preserved);
  assert.equal(
    formattedState
      .update({
        changes: { from: 0, to: preserved.length, insert: source },
        userEvent: 'undo',
      })
      .state.doc.toString(),
    source
  );
  assert.equal(
    state
      .update({
        changes: { from: 0, to: source.length, insert: formatted },
        annotations: formatLockedHead.of(true),
      })
      .state.doc.toString(),
    source
  );
  assert.throws(
    () => preserveLockedHead(source, formatted.replace('<mj-preview/>', '')),
    /structure/
  );
});

test('formatting preserves arbitrary raw text and altered metadata values', () => {
  const raw = '<mjml><mj-head><mj-raw><span>A</span> <span>B</span></mj-raw></mj-head></mjml>';
  const changedText = raw.replace('</span> <span>', '</span>\n  <span>');
  assert.equal(preserveLockedHead(raw, changedText), raw);
  const changedMeta = source.replace('name="x"', 'name="other"');
  assert.equal(preserveLockedHead(source, changedMeta), source);
});

test('marks each locked line once and moves markers with edits outside the lock', () => {
  const doc = [
    '<mjml>',
    '<mj-head>',
    '<mj-title>Title</mj-title><mj-preview/>',
    '<mj-raw>',
    '<meta name="x">',
    '</mj-raw>',
    '</mj-head>',
    '<mj-body/>',
    '</mjml>',
  ].join('\n');
  const state = EditorState.create({ doc, extensions: lockHeadElements('Locked') });
  const markedLines = (state: EditorState) => {
    const lines: number[] = [];
    for (const set of state.facet(lineNumberMarkers)) {
      for (const cursor = set.iter(); cursor.value; cursor.next()) {
        lines.push(state.doc.lineAt(cursor.from).number);
      }
    }
    return lines;
  };
  assert.deepEqual(markedLines(state), [3, 4, 5, 6]);
  const next = state.update({ changes: { from: 0, insert: '\n' } }).state;
  assert.deepEqual(markedLines(next), [4, 5, 6, 7]);
});
