/**
 * Builds the document fed to the preview <iframe>'s srcdoc.
 *
 * Important: `mjml` emits a *complete* HTML5 document (doctype + <html>
> + email-safe
 * base rules so the responsive preview behaves. If the payload is not
 * already a full document (e.g. a pasted fragment), we wrap it.
 */

import type { DevicePreset } from './types';

const BASE_HEAD = ` <meta charset="utf-8" />
 <meta name="viewport" content="width=device-width, initial-scale=1" />
 <meta http-equiv="X-UA-Compatible" content="IE=edge" />
 <style>
 html,body{margin:0;padding:0;background:#f4f4f4}
 table[border="0"] td img{display:block;border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
 </style>`;

const DOCTYPE_RE = /\s*<!doctype\s+html/i;

export interface PreviewOptions {
  device?: DevicePreset;
  /** Extra HTML injected just after <head> opens (e.g. device styles). */
  extraHead?: string;
}

export function buildPreviewDocument(html: string, options: PreviewOptions = {}): string {
  if (!html || !html.trim()) {
    return `<!doctype html><html><head>${BASE_HEAD}</head><body></body></html>`;
  }

  const head = BASE_HEAD + (options.extraHead ?? '');

  if (DOCTYPE_RE.test(html)) {
    /* Full MJML document: inject base head once, leave body untouched. */
    if (/<head[^>]*>/i.test(html)) {
      return html.replace(/<head[^>]*>/i, open => `${open}${head}`);
    }
    return html.replace(/<html[^>]*>/i, open => `${open}<head>${head}</head>`);
  }

  /* Bare fragment: produce a stand-alone email preview document. */
  const widthStyle = options.device ? ` body{width:${options.device.width}px;margin:0 auto;}` : '';
  return `<!doctype html><html><head>${head}<style>${widthStyle}</style></head><body>${html}</body></html>`;
}
