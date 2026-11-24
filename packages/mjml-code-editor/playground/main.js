import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { syntaxHighlighting } from '@codemirror/language';
import { indentWithTab } from '@codemirror/commands';
import { oneDark } from '@codemirror/theme-one-dark';
import { html } from '@codemirror/lang-html';

import {
  createMjmlEditorController,
  buildPreviewDocument,
  buildShareUrl,
  encodeSource,
  readSharedSource,
  SAMPLE_MJML,
  TEMPLATES,
} from '../src/index';
import { mjmlLanguage, mjmlHighlightStyle } from '../src/language/index';

const $ = id => document.getElementById(id);

const editorHost = $('editor');
const frame = $('preview');
const diag = $('diagnostics');
const statusEl = $('status');
const templateSelect = $('templates');
const btnDesktop = $('btn-desktop');
const btnMobile = $('btn-mobile');
const btnRefresh = $('btn-refresh');
const btnShare = $('btn-share');
const btnCopyHtml = $('btn-copy-html');
const btnDownload = $('btn-download');
const btnViewHtml = $('btn-view-html');
const btnMenu = $('btn-menu');
const actionMenu = $('action-menu');
const htmlView = $('html-view');

/* Controller drives real (browser) compilation. */
const controller = createMjmlEditorController({
  initialSource: SAMPLE_MJML,
  debounceMs: 300,
  device: 'desktop',
});

/* CodeMirror setup with the MJML language + our highlight classes.
 basicSetup already includes @codemirror/autocomplete with default
 keyboard shortcuts (Ctrl-Space / Alt-/). We add our own completion
 source on top of it later. */
const view = new EditorView({
  parent: editorHost,
  state: EditorState.create({
    doc: SAMPLE_MJML,
    extensions: [
      basicSetup,
      oneDark,
      syntaxHighlighting(mjmlHighlightStyle),
      mjmlLanguage,
      keymap.of([indentWithTab]),
      EditorView.lineWrapping,
      EditorView.updateListener.of(u => {
        if (u.docChanged) controller.setSource(u.state.doc.toString());
      }),
    ],
  }),
});

/* Render helpers ---------------------------------------------------- */

function renderPreview() {
  const state = controller.getState();
  const result = state.lastResult;
  if (!result || result.isEmpty) {
    frame.srcdoc = buildPreviewDocument('');
    return;
  }
  frame.srcdoc = buildPreviewDocument(result.html, {
    device: controller.getDevicePreset(),
  });
}

function renderDiagnostics() {
  const result = controller.getState().lastResult;
  if (!result || result.isEmpty) {
    diag.className = 'diagnostics ok';
    diag.textContent = 'Ready.';
    return;
  }
  if (result.diagnostics.length === 0) {
    diag.className = 'diagnostics ok';
    diag.textContent = 'Compiled cleanly.';
    return;
  }
  const errs = result.diagnostics.filter(d => d.severity === 'error');
  const others = result.diagnostics.filter(d => d.severity !== 'error');
  const top = (errs.length ? errs : others)[0];
  const loc = top.line ? ':' + top.line + (top.column ? ':' + top.column : '') : '';
  diag.className = errs.length ? 'diagnostics err' : 'diagnostics warn';
  const tail = result.diagnostics.length > 1 ? ' (' + result.diagnostics.length + ' total)' : '';
  diag.textContent = (errs.length ? 'Error' : 'Warning') + loc + ' - ' + top.message + tail;
}

function renderStatus() {
  const s = controller.getState();
  statusEl.textContent =
    s.device + (s.compiling ? ' · compiling' : ' · ' + s.source.length + ' chars');
}

/* Controller subscriptions ----------------------------------------- */
controller.on('compiled', () => {
  renderPreview();
  renderDiagnostics();
  renderStatus();
  if (!htmlView.hidden) refreshHtmlView();
});

controller.on('change', () => {
  renderStatus();
});

controller.on('error', err => {
  diag.className = 'diagnostics err';
  diag.textContent = 'Compile crashed: ' + err.message;
});

/* Toolbar ----------------------------------------------------------- */

function seedTemplateMenu() {
  for (const t of TEMPLATES) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.label;
    templateSelect.appendChild(opt);
  }
  templateSelect.value = 'sample';
  templateSelect.addEventListener('change', () => {
    const picked = TEMPLATES.find(t => t.id === templateSelect.value);
    if (!picked) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: picked.source },
    });
    controller.setSource(picked.source);
  });
}

function markDevice(mode) {
  btnDesktop.classList.toggle('active', mode === 'desktop');
  btnMobile.classList.toggle('active', mode === 'mobile');
  btnDesktop.setAttribute('aria-pressed', String(mode === 'desktop'));
  btnMobile.setAttribute('aria-pressed', String(mode === 'mobile'));
  const preview = $('preview');
  if (mode === 'mobile') {
    preview.classList.add('mobile');
  } else {
    preview.classList.remove('mobile');
  }
}

btnDesktop.addEventListener('click', () => {
  controller.setDevice('desktop');
  markDevice('desktop');
  renderPreview();
});

btnMobile.addEventListener('click', () => {
  controller.setDevice('mobile');
  markDevice('mobile');
  renderPreview();
});

btnRefresh.addEventListener('click', () => {
  controller.setSource(view.state.doc.toString());
  controller.refresh();
});

btnShare.addEventListener('click', async () => {
  const src = view.state.doc.toString();
  const url = buildShareUrl(src, { baseUrl: location.origin });
  history.replaceState(null, '', '?data=' + encodeURIComponent(encodeSource(src)));
  try {
    await navigator.clipboard.writeText(url);
    flash(btnShare);
  } catch {
    prompt('Share URL:', url);
  }
});

btnCopyHtml.addEventListener('click', async () => {
  const html = controller.getState().lastResult?.html ?? '';
  try {
    await navigator.clipboard.writeText(html);
    flash(btnCopyHtml);
  } catch {
    prompt('HTML:', html);
  }
});

btnDownload.addEventListener('click', () => {
  const blob = new Blob([view.state.doc.toString()], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'template.mjml';
  a.click();
  URL.revokeObjectURL(a.href);
});

// Swap only the button's text label so its leading <i> icon glyph survives.
function flash(btn) {
  const label = Array.from(btn.childNodes).find(n => n.nodeType === 3 && n.textContent.trim());
  if (!label) return;
  const prev = label.textContent;
  label.textContent = ' Copied! ';
  setTimeout(() => (label.textContent = prev), 1200);
}

/* Split resizer ------------------------------------------------------ */

const split = $('split');
const resizer = $('split-resizer');
const MIN_FRAC = 0.15;
const MAX_FRAC = 0.85;

let editorFrac = 0.5;

// A focusable resizable separator implements the slider pattern (WAI-ARIA).
// role stays 'separator' (set in markup); we supply the slider value axis.
// Orientation is horizontal because the handle slides left/right.
resizer.setAttribute('aria-orientation', 'horizontal');
resizer.setAttribute('aria-label', 'Resize editor and preview panes');
resizer.setAttribute('aria-valuemin', String(Math.round(MIN_FRAC * 100)));
resizer.setAttribute('aria-valuemax', String(Math.round(MAX_FRAC * 100)));

function applySplit() {
  const previewFrac = 1 - editorFrac;
  split.style.gridTemplateColumns = editorFrac + 'fr 8px ' + previewFrac + 'fr';
  // Expose the split to assistive tech as a horizontal slider (percent).
  resizer.setAttribute('aria-valuenow', String(Math.round(editorFrac * 100)));
  resizer.setAttribute('aria-valuetext', Math.round(editorFrac * 100) + '% editor');
  view.requestMeasure();
}

function clampFrac(value) {
  return Math.min(MAX_FRAC, Math.max(MIN_FRAC, value));
}

function fracFromClientX(clientX) {
  const rect = split.getBoundingClientRect();
  if (rect.width <= 0) return editorFrac;
  return clampFrac((clientX - rect.left) / rect.width);
}

let dragging = false;

function setDragging(on) {
  dragging = on;
  resizer.classList.toggle('dragging', on);
  // Suppress text selection app-wide while dragging and keep the resize
  // cursor steady over child elements. Teardown below is guaranteed, so
  // this can never stick on and leak the cursor across the page.
  document.body.classList.toggle('nosel', on);
}

function endDrag(pointerId) {
  if (!dragging) return;
  if (pointerId != null && resizer.hasPointerCapture(pointerId)) {
    try {
      resizer.releasePointerCapture(pointerId);
    } catch {
      /* pointer already released */
    }
  }
  setDragging(false);
}

function setupResizer() {
  resizer.addEventListener('pointerdown', e => {
    e.preventDefault();
    // Capture may not survive until pointerup on every engine, so the
    // teardown never relies on it (see endDrag / window listeners).
    resizer.setPointerCapture?.(e.pointerId);
    setDragging(true);
  });

  resizer.addEventListener('pointermove', e => {
    if (!dragging) return;
    editorFrac = fracFromClientX(e.clientX);
    applySplit();
  });

  // Window-level release handlers guarantee we clear the drag state even if
  // the pointer is lifted off the handle or capture was lost mid-drag.
  window.addEventListener('pointerup', e => endDrag(e.pointerId));
  window.addEventListener('pointercancel', e => endDrag(e.pointerId));
  resizer.addEventListener('lostpointercapture', () => endDrag(null));

  resizer.addEventListener('keydown', e => {
    let step = 0;
    if (e.key === 'ArrowLeft') step = -0.02;
    else if (e.key === 'ArrowRight') step = 0.02;
    else if (e.key === 'Home') editorFrac = MIN_FRAC;
    else if (e.key === 'End') editorFrac = MAX_FRAC;
    else return;
    e.preventDefault();
    editorFrac = clampFrac(editorFrac + step);
    applySplit();
  });
}

/* Generated-HTML view --------------------------------------------- */

let htmlCodeView = null;

function ensureHtmlView() {
  if (htmlCodeView) return;
  htmlCodeView = new EditorView({
    parent: htmlView,
    state: EditorState.create({
      doc: controller.getState().lastResult?.html ?? '',
      extensions: [
        basicSetup,
        oneDark,
        html(),
        EditorView.editable.of(false),
        EditorState.readOnly.of(true),
        EditorView.lineWrapping,
      ],
    }),
  });
}

function refreshHtmlView() {
  if (!htmlCodeView) return;
  const html = controller.getState().lastResult?.html ?? '';
  htmlCodeView.dispatch({
    changes: { from: 0, to: htmlCodeView.state.doc.length, insert: html },
    annotations: [],
  });
}

btnViewHtml.addEventListener('click', () => {
  const showing = htmlView.hidden;
  htmlView.hidden = !showing;
  frame.hidden = showing;
  btnViewHtml.classList.toggle('active', showing);
  // The device presets only affect the rendered preview, so they are
  // meaningless while the read-only HTML source is on screen.
  btnDesktop.disabled = showing;
  btnMobile.disabled = showing;
  if (showing) {
    ensureHtmlView();
    refreshHtmlView();
  } else {
    renderPreview();
  }
});

/* Dot menu ---------------------------------------------------------- */

function openMenu() {
  actionMenu.hidden = false;
  btnMenu.setAttribute('aria-expanded', 'true');
  const first = actionMenu.querySelector('button');
  if (first) first.focus();
}

function closeMenu(returnFocus) {
  if (actionMenu.hidden) return;
  actionMenu.hidden = true;
  btnMenu.setAttribute('aria-expanded', 'false');
  if (returnFocus) btnMenu.focus();
}

function isMenuOpen() {
  return !actionMenu.hidden;
}

btnMenu.addEventListener('click', () => {
  if (isMenuOpen()) closeMenu(true);
  else openMenu();
});

// Close on outside click or Escape, and after choosing an item.
document.addEventListener('click', e => {
  if (!isMenuOpen()) return;
  if (actionMenu.contains(e.target) || btnMenu.contains(e.target)) return;
  closeMenu(false);
});

actionMenu.addEventListener('click', () => {
  if (isMenuOpen()) closeMenu(true);
});

actionMenu.addEventListener('keydown', e => {
  const items = Array.from(actionMenu.querySelectorAll('button'));
  const idx = items.indexOf(document.activeElement);
  if (e.key === 'Escape') {
    e.preventDefault();
    closeMenu(true);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    items[(idx + 1) % items.length]?.focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    items[(idx - 1 + items.length) % items.length]?.focus();
  }
});

/* Boot -------------------------------------------------------------- */
seedTemplateMenu();
markDevice('desktop');
renderStatus();
setupResizer();
applySplit();
/* On load, honor a shared?data= link if present; otherwise start from
 the sample. Either way, kick an initial compile so the preview fills in. */
const shared = readSharedSource(location.search);
if (shared !== null) {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: shared },
  });
  controller.setSource(shared);
} else {
  controller.setSource(SAMPLE_MJML);
}
controller.refresh();
