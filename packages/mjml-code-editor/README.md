"# @blather/mjml-code-editor

Headless, framework-agnostic primitives that reproduce the core of
[`mjml.io/try-it-live`](https://mjml.io/try-it-live): an editable MJML
source pane driven by client-side compilation into a live HTML preview.

This is the **logic/language layer only**. There is no JSX here — a React
(or any) wrapper binds to the imperative controller and renders a CodeMirror
editor on the left and an `<iframe>` preview on the right. That wrapper is
intentionally left to `src/components/` so this package stays isolated and
can later become a real workspace/sub-package.

## How the live editor breaks down → this package

| try-it-live concern                               | implemented as                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Left pane: editable MJML with syntax highlighting | `src/language/mjml.ts` — CodeMirror 6 `StreamLanguage` tokenizer + `HighlightStyle` |
| Client-side compile on typing pause               | `src/compile.ts` (wraps `mjml-browser`) + `src/debounce.ts`                         |
| Right pane: compiled responsive HTML in an iframe | `src/preview.ts` → `buildPreviewDocument(html, {device})`                           |
| Diagnostics / validation strip                    | normalized `EditorDiagnostic[]` on `CompileResult`                                  |
| Desktop/mobile toggle                             | `DEVICE_PRESETS` + controller `setDevice()`                                         |
| Share via URL (`?data=<base64>`)                  | `src/share.ts` (UTF-8-safe base64)                                                  |
| Starter doc + template menu                       | `src/sample.ts` (`SAMPLE_MJML`, `TEMPLATES`)                                        |
| Glue / state / events                             | `src/controller.ts` (`MjmlEditorController`)                                        |

## Why `mjml-browser` and not `mjml`

The plain `mjml` npm package is Node-only (it pulls `fs`/`vm` for
`mj-include`). The playground compiles in the browser, so this package
depends on the browser-safe `mjml-browser` build, which exposes the same
`(source, options) => { html, errors }` contract. A local `mjml-browser.d.ts`
supplies the typings because the dependency ships none.

## Controller sketch

```ts
import {
  createMjmlEditorController,
  buildPreviewDocument,
  SAMPLE_MJML,
} from '@blather/mjml-code-editor';

const ctrl = createMjmlEditorController({ initialSource: SAMPLE_MJML, device: 'desktop' });

ctrl.on('compiled', res => {
  iframe.srcdoc = buildPreviewDocument(res.html, { device: ctrl.getDevicePreset() });
  renderDiagnostics(res.diagnostics);
});

/* feed edits from CodeMirror: */
cmView.updateListener.of(u => u.docChanged && ctrl.setSource(u.state.doc.toString()));

ctrl.refresh(); // force compile, bypassing debounce
```

## Sub-path exports

- `@blather/mjml-code-editor` — controller + all headless utilities
- `@blather/mjml-code-editor/language` — `mjmlLanguage`, `mjmlHighlightStyle`

## Scripts

- `npm install` — installs deps + peer/dev CodeMirror packages for typechecking
- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — emit `dist/` declarations (config present; wire CI when promoted)

## Status

Reverse-engineered structure compiles clean (`tsc --noEmit`). The MJML
tokenizer is intentionally heuristic (HTML-shaped), which matches the
lightweight highlighting the live editor shows; replace with a full Lezer
grammar if richer parsing (autocomplete, tag balancing) is wanted later.
"
