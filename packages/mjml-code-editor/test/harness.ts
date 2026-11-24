/**
 * Vanilla smoke harness for @blather/mjml-code-editor.
 *
 * Framework-free: run with plain `node` after compiling to CommonJS
 * (see package.json `harness` script). Uses only node:assert.
 *
 * Honesty about what runs in plain Node:
 * - pure logic (debounce, share codec, preview doc builder, normalization)
 * - the controller pipeline driven by an INJECTED fake compiler.
 * We do NOT import mjml-browser: it is a browser build that would not
 * behave under bare Node, so asserting against it would be a lie. The
 * injected compiler stands in for the exact
 * `(source, options) => { html, errors }` contract compile() depends on.
 */

import assert from 'node:assert/strict';

import {
  MjmlEditorController,
  createMjmlEditorController,
  compile,
  isBlank,
  debounce,
  buildPreviewDocument,
  encodeSource,
  decodeSource,
  buildShareUrl,
  readSharedSource,
  SAMPLE_MJML,
  DEVICE_PRESETS,
  type CompileResult,
  type MjmlCompiler,
} from '../src';

/* Whitespace sample without embedding escape sequences in literals. */
const WS = String.fromCharCode(32, 10, 9, 32);

let checks = 0;
const pass = (_label: string) => {
  checks++;
};

/* ---------------- debounce ---------------- */
async function testDebounce() {
  let calls = 0;
  let lastArg: number | null = null;
  const fn = debounce((n: number) => {
    calls++;
    lastArg = n;
  }, 5);
  fn(1);
  fn(2);
  fn(3);
  assert.equal(calls, 0, 'coalesced: nothing yet');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(calls, 1, 'one trailing call');
  assert.equal(lastArg, 3, 'last arg wins');
  pass('debounce trailing');

  let flushed = 0;
  const d2 = debounce(() => flushed++, 1000);
  d2();
  d2.flush();
  assert.equal(flushed, 1, 'flush invokes immediately');
  pass('debounce flush');

  let cancelled = 0;
  const d3 = debounce(() => cancelled++, 5);
  d3();
  d3.cancel();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(cancelled, 0, 'cancel suppresses');
  pass('debounce cancel');
}

/* ---------------- share codec ---------------- */
function testShare() {
  const src = 'Hi cafe emoji here — accent';
  const enc = encodeSource(src);
  assert.match(enc, /^[A-Za-z0-9+/]+=*$/, 'base64 alphabet');
  assert.equal(decodeSource(enc), src, 'utf-8 round trip');
  pass('share utf-8 round-trip');

  const url = buildShareUrl('<mjml>...</mjml>', { baseUrl: 'https://ex.dev' });
  assert.match(url, /\?data=/, 'query param');
  const round = readSharedSource(url.split('?')[1] ?? '', { param: 'data' });
  assert.equal(round, '<mjml>...</mjml>', 'link round trip');
  assert.equal(readSharedSource('?other=1', { param: 'data' }), null, 'missing param -> null');
  assert.equal(readSharedSource('', { param: 'data' }), null, 'empty -> null');
  pass('share url round-trip');
}

/* ---------------- preview doc ---------------- */
function testPreview() {
  const emptyDoc = buildPreviewDocument('');
  assert.match(emptyDoc, /<!doctype html>/i, 'empty still full doc');
  pass('preview empty');

  const full = '<!doctype html><html><head><title>t</title></head><body><p>hi</p></body></html>';
  const out = buildPreviewDocument(full);
  const headCount = (out.match(/<head/gi) ?? []).length;
  assert.equal(headCount, 1, 'does not double-wrap head');
  assert.match(out, /viewport/i, 'base meta injected');
  assert.match(out, /hi/, 'original body preserved');
  pass('preview full-doc single head');

  const frag = '<p>hello</p>';
  const wrapped = buildPreviewDocument(frag, { device: DEVICE_PRESETS.mobile });
  assert.match(wrapped, /<!doctype html>/i, 'fragment wrapped');
  assert.match(wrapped, /hello/, 'fragment kept');
  assert.match(wrapped, /width:375px/, 'device width applied');
  pass('preview fragment wrap + device');
}

/* ---------------- compile normalization ---------------- */
async function testCompile() {
  assert.ok(isBlank(WS), 'blank detection');
  assert.ok(!isBlank('x'), 'non-blank');
  pass('isBlank');

  const okResult = await compile('src', {}, () => ({ html: '<div/>' }));
  assert.equal(okResult.ok, true, 'ok when no errors');
  assert.equal(okResult.html, '<div/>', 'html passthrough');
  assert.deepEqual(okResult.diagnostics, [], 'no diagnostics');
  assert.equal(okResult.isEmpty, false);
  pass('compile ok path');

  const empty = await compile(WS, {}, () => ({ html: 'never' }));
  assert.equal(empty.isEmpty, true, 'empty short-circuit');
  assert.equal(empty.html, '', 'empty yields no html');
  pass('compile empty');

  const mixed = await compile('src', {}, () => ({
    html: 'oops',
    errors: [{ message: 'bad tag', line: 3, column: 1, tag: 'mj-foo' }, { message: 'odd attr' }],
  }));
  assert.equal(mixed.ok, false, 'hasErrors flips ok');
  assert.equal(mixed.diagnostics[0].severity, 'error', 'positioned -> error');
  assert.equal(mixed.diagnostics[0].line, 3, 'line preserved');
  assert.equal(mixed.diagnostics[0].tagName, 'mj-foo', 'tag preserved');
  assert.equal(mixed.diagnostics[1].severity, 'warning', 'positionless -> warning');
  pass('compile diagnostics normalization');

  /* throwing compiler is contained as an error diagnostic, not a throw */
  const thrown = await compile('src', {}, () => {
    throw new Error('kaboom');
  });
  assert.equal(thrown.ok, false, 'thrown treated as failure');
  assert.equal(thrown.diagnostics[0].severity, 'error');
  assert.match(thrown.diagnostics[0].message, /kaboom/, 'message captured');
  pass('compile throw containment');
}

/* ---------------- controller pipeline ---------------- */
async function testController() {
  let sawChange = false;
  /* Box so control-flow analysis doesn't collapse this to `never`.
   * Assignments happen only inside callbacks TS can't trace; a plain
   * `let` initialized to null would narrow to `null` then `never`. */
  const compiledBox: { result: CompileResult | null } = { result: null };
  const fakeCompiler: MjmlCompiler = s => ({ html: '<out>' + s + '</out>' });

  const ctrl = createMjmlEditorController({
    initialSource: SAMPLE_MJML,
    debounceMs: 5,
    device: 'mobile',
    compiler: fakeCompiler,
  });

  assert.equal(ctrl.getState().device, 'mobile', 'initial device');
  assert.equal(ctrl.getState().source, SAMPLE_MJML, 'initial source');
  assert.equal(ctrl.getDevicePreset().width, 375, 'preset lookup');
  pass('controller init state');

  const off = ctrl.on('change', () => {
    sawChange = true;
  });
  const offC = ctrl.on('compiled', r => {
    compiledBox.result = r;
  });

  /* Change is synchronous/eager; compiled is debounced. */
  ctrl.setSource('<mjml>v2</mjml>');
  assert.ok(sawChange, 'change fired immediately');
  assert.equal(compiledBox.result, null, 'compiled not yet (debounced)');
  pass('controller eager change vs debounced compile');

  /* Force through the debounce timer immediately. */
  ctrl.refresh();
  await new Promise(r => setTimeout(r, 30));
  /* Read through an explicit cast so TS control-flow can't collapse the callback-assigned field to never. */
  const result = compiledBox.result as CompileResult | null;
  assert.ok(result, 'compiled arrived after refresh');
  assert.equal(result?.html, '<out><mjml>v2</mjml></out>', 'fake compiler used');
  assert.equal(ctrl.getState().compiling, false, 'settled compiling=false');
  pass('controller compiled pipeline');

  /* setDevice notifies change and swaps preset. */
  sawChange = false;
  ctrl.setDevice('desktop');
  assert.ok(sawChange, 'setDevice emits change');
  assert.equal(ctrl.getState().device, 'desktop');
  assert.equal(ctrl.getDevicePreset().width, 800, 'desktop preset');
  /* no-op device set should not re-emit */
  sawChange = false;
  ctrl.setDevice('desktop');
  assert.ok(!sawChange, 'same device is a no-op');
  pass('controller device switching');

  /* unsubscribe + dispose */
  off();
  offC();
  sawChange = false;
  ctrl.setSource('again');
  assert.ok(!sawChange, 'handler removed via unsubscribe');
  assert.equal(ctrl.getState().source, 'again', 'source still updates');

  const c2 = new MjmlEditorController();
  c2.dispose();
  assert.equal(c2.getState().source, '', 'dispose leaves clean instance');
  pass('controller unsubscribe/dispose');
}

async function main() {
  await testDebounce();
  testShare();
  testPreview();
  await testCompile();
  await testController();
  console.log('OK - ' + checks + ' checks passed');
}

main().then(undefined, err => {
  console.error('FAIL:', err instanceof Error ? (err.stack ?? err.message) : String(err));
  /* Reject so Node exits non-zero without needing @types/node. */
  throw err;
});
