import type { EditorMode } from './types';

// Persisted editor surface preference, mirroring the way the theme mode and
// the code formatter settings are stored: one localStorage key holding a
// scalar, read defensively and coerced back into a known mode so a stale or
// corrupt value never crashes the provider or selects an impossible surface.
export const EDITOR_MODE_KEY = 'blather-editor-mode';

const MODES: EditorMode[] = ['basic', 'code'];

// Best-effort read; storage may be unavailable (private mode, SSR, etc.).
export function readStoredEditorMode(): EditorMode {
  try {
    const v = localStorage.getItem(EDITOR_MODE_KEY);
    return MODES.includes(v as EditorMode) ? (v as EditorMode) : 'basic';
  } catch {
    return 'basic';
  }
}

// Persist the chosen surface. Silent on failure so a write never breaks a
// mode switch just because storage is locked (private browsing, quota, etc.).
export function storeEditorMode(mode: EditorMode): void {
  try {
    localStorage.setItem(EDITOR_MODE_KEY, mode);
  } catch {
    // ignore – persistence is best-effort
  }
}
