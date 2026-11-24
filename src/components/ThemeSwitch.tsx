'use client';

import { useEffect, useRef, useState } from 'react';
import { applyTheme, readStoredMode, type ThemeMode } from '@/lib/theme';

const OPTIONS: { id: ThemeMode; label: string; icon: string }[] = [
  { id: 'auto', label: 'Auto', icon: 'fa-circle-half-stroke' },
  { id: 'light', label: 'Light', icon: 'fa-sun' },
  { id: 'dark', label: 'Dark', icon: 'fa-moon' },
];

// Bootstrap color-mode menu: a "Theme" toggle revealing Auto / Light / Dark.
// The choice is persisted in localStorage and applied to <html data-theme>;
// 'auto' additionally follows the OS preference while selected.
export function ThemeSwitch() {
  const [mode, setMode] = useState<ThemeMode>('auto');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  // Hydrate the selection from storage on mount, then keep <html> in sync.
  useEffect(() => {
    const stored = readStoredMode();
    setMode(stored);
    applyTheme(stored);
  }, []);

  useEffect(() => {
    applyTheme(mode);
  }, [mode]);

  // While 'auto', react live to OS dark/light changes.
  useEffect(() => {
    if (mode !== 'auto') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('auto');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  // Dismiss on outside click; focus returns to the toggle after choosing.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const choose = (next: ThemeMode) => {
    setMode(next);
    try {
      localStorage.setItem('blather-theme', next);
    } catch {
      /* storage unavailable; the selection still applies for this session */
    }
    setOpen(false);
    btnRef.current?.focus();
  };

  const currentIcon = OPTIONS.find(o => o.id === mode)?.icon ?? OPTIONS[0].icon;

  return (
    <div className="theme-menu" ref={wrapRef}>
      <button
        type="button"
        ref={btnRef}
        className="theme-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Color theme"
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <i className={`fa-solid ${currentIcon} theme-toggle-icon`} aria-hidden="true" />
        <span>Theme</span>
        <i className="fa-solid fa-angle-down theme-caret" aria-hidden="true" />
      </button>

      {open && (
        <ul className="theme-list" role="menu">
          {OPTIONS.map(opt => (
            <li role="none" key={opt.id}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={mode === opt.id}
                className="theme-option"
                onClick={() => choose(opt.id)}
              >
                <i className={`fa-solid ${opt.icon} theme-option-icon`} aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
