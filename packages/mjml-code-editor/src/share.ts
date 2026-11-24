/**
 * Share / import encoding, mirroring the playground's `?data=` link.
 *
 * MJML source commonly carries non-Latin1 characters (emoji, accents),
 * so plain btoa/atob would throw. These helpers round-trip arbitrary
 * UTF-8 through base64 safely and are also `URLSearchParams`-friendly.
 */

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSource(source: string): string {
  const bytes = new TextEncoder().encode(source);
  return bytesToBase64(bytes);
}

export function decodeSource(encoded: string): string {
  const bytes = base64ToBytes(encoded);
  return new TextDecoder().decode(bytes);
}

export interface ShareLinkOptions {
  /** Query parameter name; matches the playground convention. */
  param?: string;
  /** Override the base origin for the link (tests, SSR-safe). */
  baseUrl?: string;
}

export function buildShareUrl(source: string, options: ShareLinkOptions = {}): string {
  const param = options.param ?? 'data';
  const base = options.baseUrl ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/?${param}=${encodeURIComponent(encodeSource(source))}`;
}

/** Extracts shared MJML from a search string/hash, or null if absent. */
export function readSharedSource(search: string, options: ShareLinkOptions = {}): string | null {
  const param = options.param ?? 'data';
  const raw = search.replace(/^\?/, '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const value = params.get(param);
  if (!value) return null;
  try {
    return decodeSource(value);
  } catch {
    /* Tolerate legacy/plain btoa payloads and bad padding. */
    return null;
  }
}
