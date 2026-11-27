import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomUtils, parseDocument } from 'htmlparser2';
import { updateEmailLocale, updateEmailMetadata } from './emailMetadata.ts';

const settings = {
  title: 'Title & "quotes" <tag>',
  summary: 'Preview & details',
  summaryImage: 'https://example.com/image.png',
};

function elements(source: string, name: string) {
  return DomUtils.getElementsByTagName(name, parseDocument(source), true);
}

test('creates a head and all requested metadata without changing the body', () => {
  const body =
    '<mj-body><mj-section><mj-column><mj-text>Keep</mj-text></mj-column></mj-section></mj-body>';
  const result = updateEmailMetadata(`<mjml>${body}</mjml>`, settings);
  assert.ok(result.includes(body));
  assert.equal(DomUtils.textContent(elements(result, 'mj-title')[0]), settings.title);
  assert.equal(DomUtils.textContent(elements(result, 'mj-preview')[0]), settings.summary);
  const metas = elements(result, 'meta');
  assert.equal(metas.length, 8);
  for (const [attribute, name, value] of [
    ['property', 'og:type', 'website'],
    ['property', 'og:title', settings.title],
    ['property', 'og:description', settings.summary],
    ['property', 'og:image', settings.summaryImage],
    ['name', 'twitter:card', 'summary'],
    ['name', 'twitter:title', settings.title],
    ['name', 'twitter:description', settings.summary],
    ['name', 'twitter:image', settings.summaryImage],
  ]) {
    assert.equal(metas.find(meta => meta.attribs[attribute] === name)?.attribs.content, value);
  }
  assert.equal(updateEmailMetadata(result, settings), result);
});

test('updates existing metadata while preserving unrelated head and raw content', () => {
  const source = `<mjml><mj-head>
<mj-title>Old</mj-title><mj-preview>Old preview</mj-preview>
<mj-style>.keep { color: red; }</mj-style>
<mj-raw><meta property="og:url" content="https://example.com/keep"><meta property='og:title' content='old' data-extra='keep'><meta name="other" content="keep"><!-- keep --></mj-raw>
<mj-raw><meta property="og:title" content="duplicate"><meta name="twitter:image" content="old"></mj-raw>
</mj-head><mj-body><mj-text>Body</mj-text></mj-body></mjml>`;
  const result = updateEmailMetadata(source, settings);
  assert.ok(result.includes('<mj-style>.keep { color: red; }</mj-style>'));
  assert.ok(result.includes('<meta name="other" content="keep"><!-- keep -->'));
  const metas = elements(result, 'meta');
  assert.equal(
    metas.find(meta => meta.attribs.property === 'og:url')?.attribs.content,
    'https://example.com/keep'
  );
  assert.equal(metas.filter(meta => meta.attribs.property === 'og:title').length, 1);
  assert.equal(
    metas.find(meta => meta.attribs.property === 'og:title')?.attribs['data-extra'],
    'keep'
  );
  assert.equal(
    metas.find(meta => meta.attribs.name === 'twitter:image')?.attribs.content,
    settings.summaryImage
  );
  assert.equal(updateEmailMetadata(result, settings), result);
});

test('handles self-closing head and raw tags and rejects incomplete documents', () => {
  const head = updateEmailMetadata('<mjml><mj-head/><mj-body/></mjml>', settings);
  assert.equal(elements(head, 'meta').length, 8);
  const raw = updateEmailMetadata('<mjml><mj-head><mj-raw/></mj-head><mj-body/></mjml>', settings);
  assert.equal(elements(raw, 'meta').length, 8);
  assert.throws(() => updateEmailMetadata('<mjml><mj-head>', settings), /incomplete/);
  assert.throws(
    () => updateEmailMetadata('<mjml><mj-head></mj-head><mj-head></mj-head></mjml>', settings),
    /multiple/
  );
});

test('adds and updates the root language and direction without changing other markup', () => {
  const source = `<mjml data-keep="a > b"><mj-body>Body</mj-body></mjml>`;
  const english = updateEmailLocale(source, 'en');
  assert.equal(
    english,
    `<mjml data-keep="a > b" lang="en" dir="ltr"><mj-body>Body</mj-body></mjml>`
  );
  assert.equal(updateEmailLocale(english, 'en'), english);
  const arabic = updateEmailLocale(english, 'ar');
  assert.equal(
    arabic,
    `<mjml data-keep="a > b" lang="ar" dir="rtl"><mj-body>Body</mj-body></mjml>`
  );
  assert.equal(
    updateEmailLocale(arabic, 'fr-CA'),
    `<mjml data-keep="a > b" lang="fr-CA" dir="ltr"><mj-body>Body</mj-body></mjml>`
  );
});

test('replaces unusual root attributes and rejects invalid input', () => {
  const source = `<mjml lang dir='rtl' other="keep"><mj-body/></mjml>`;
  assert.equal(
    updateEmailLocale(source, 'es'),
    `<mjml lang="es" dir="ltr" other="keep"><mj-body/></mjml>`
  );
  assert.throws(() => updateEmailLocale(source, 'not a locale'), RangeError);
  assert.throws(() => updateEmailLocale('<mjml>', 'en'), /incomplete/);
});

test('preserves regional language tags in MJML', () => {
  for (const locale of ['en-GB', 'fr-CA', 'es-MX', 'pt-BR']) {
    const result = updateEmailLocale('<mjml><mj-body/></mjml>', locale);
    const root = elements(result, 'mjml')[0];
    assert.equal(root.attribs.lang, locale);
    assert.equal(root.attribs.dir, 'ltr');
  }
});

test('removes language and direction when no locale is selected', () => {
  const source = `<mjml data-keep="a > b" lang="en" dir='ltr'><mj-body>Body</mj-body></mjml>`;
  const result = updateEmailLocale(source, '');
  assert.equal(result, `<mjml data-keep="a > b"><mj-body>Body</mj-body></mjml>`);
  assert.equal(updateEmailLocale(result, ''), result);
  assert.equal(
    updateEmailLocale('<mjml lang dir><mj-body/></mjml>', ''),
    '<mjml><mj-body/></mjml>'
  );
  assert.equal(
    updateEmailLocale(result, 'fr'),
    `<mjml data-keep="a > b" lang="fr" dir="ltr"><mj-body>Body</mj-body></mjml>`
  );
});
