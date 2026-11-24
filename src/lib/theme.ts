export type ThemeMode = 'auto' | 'light' | 'dark';

export const THEME_KEY = 'blather-theme';

const MODES: ThemeMode[] = ['auto', 'light', 'dark'];

function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

// Coerce any stored value into a known mode, defaulting to 'auto'.
export function readStoredMode(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return MODES.includes(v as ThemeMode) ? (v as ThemeMode) : 'auto';
  } catch {
    return 'auto';
  }
}

// Map a chosen mode to the concrete theme actually applied to <html>.
export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'auto' ? (prefersDark() ? 'dark' : 'light') : mode;
}

// Apply the mode to <html data-theme> and report the concrete theme used.
export function applyTheme(mode: ThemeMode): 'light' | 'dark' {
  const effective = resolveTheme(mode);
  const root = document.documentElement;
  if (root.dataset.theme !== effective) root.dataset.theme = effective;
  return effective;
}

// Inline bootstrap script (runs before paint to prevent a light→dark flash).
// Deliberately dependency-free plain JS; kept in sync with the rules above.
export const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_KEY}';var m=localStorage.getItem(k);m=(m==='light'||m==='dark'||m==='auto')?m:'auto';var d=m==='auto'&&(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=m==='auto'?(d?'dark':'light'):m;}catch(e){document.documentElement.dataset.theme='light';}})();`;
