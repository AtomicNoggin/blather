import { useEffect, useRef, useState } from 'react';
import { useEditor } from './EditorContext';
import type { EditorMode } from './types';

const MODE_OPTIONS: { id: EditorMode; label: string; icon: string }[] = [
  { id: 'basic', label: 'Basic Editor', icon: 'fa-wand-magic-sparkles' },
  { id: 'code', label: 'Code Editor', icon: 'fa-code' },
];

// Bootstrap color-mode style dropdown, mirroring ThemeSwitch, that flips the
// active editor surface. Choosing a mode routes through the provider's
// handleMode, which syncs the latest MJML between editors before switching.
function ModeMenu() {
  const { mode, handleMode } = useEditor();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const choose = (next: EditorMode) => {
    setOpen(false);
    btnRef.current?.focus();
    handleMode(next);
  };

  const currentIcon = MODE_OPTIONS.find(o => o.id === mode)?.icon ?? MODE_OPTIONS[0].icon;

  return (
    <div className="theme-menu mode-menu" ref={wrapRef}>
      <button
        type="button"
        ref={btnRef}
        className="theme-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Editor mode"
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <i className={`fa-solid ${currentIcon} theme-toggle-icon`} aria-hidden="true" />
        <span>Mode</span>
        <i className="fa-solid fa-angle-down theme-caret" aria-hidden="true" />
      </button>

      {open && (
        <ul className="theme-list" role="menu">
          {MODE_OPTIONS.map(opt => (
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

export function TopBar() {
  const { templateName, status, device, handleDevice, saving, isLoaded, handleSave } = useEditor();
  return (
    <header className="topbar">
      <div className="topbar-info">
        <ModeMenu />
        <span className="tplname">{templateName}</span>
        {status && <span className="status">{status}</span>}
      </div>

      <div className="device-group" role="group" aria-label="Canvas size">
        <button
          type="button"
          className={`device-btn${device === 'desktop' ? ' is-active' : ''}`}
          aria-pressed={device === 'desktop'}
          aria-label="Desktop preview"
          title="Desktop preview"
          onClick={() => handleDevice('desktop')}
        >
          <i className="fa-solid fa-desktop" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`device-btn${device === 'mobile' ? ' is-active' : ''}`}
          aria-pressed={device === 'mobile'}
          aria-label="Mobile preview"
          title="Mobile preview"
          onClick={() => handleDevice('mobile')}
        >
          <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" />
        </button>
      </div>

      <button onClick={handleSave} disabled={saving || !isLoaded} className="save">
        {saving ? 'Saving…' : 'Save'}
      </button>
    </header>
  );
}
