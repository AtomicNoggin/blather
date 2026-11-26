import { useEffect, useRef, useState } from 'react';
import { useTranslations } from '@/i18n';
import { useEditor } from './EditorContext';
import type { EditorMode } from './types';

function ModeMenu() {
  const t = useTranslations('editor');
  const { mode, handleMode } = useEditor();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const MODE_OPTIONS: { id: EditorMode; label: string; icon: string }[] = [
    { id: 'basic', label: t('modes.basic'), icon: 'fa-wand-magic-sparkles' },
    { id: 'code', label: t('modes.code'), icon: 'fa-code' },
  ];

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
        aria-label={t('modeAria')}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <i className={`fa-solid ${currentIcon} theme-toggle-icon`} aria-hidden="true" />
        <span>{t('modeLabel')}</span>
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
  const t = useTranslations('editor');
  const commonT = useTranslations('common');
  const { templateName, status, device, handleDevice, saving, isLoaded, handleSave } = useEditor();
  return (
    <header className="topbar">
      <div className="topbar-info">
        <ModeMenu />
        <span className="tplname">{templateName}</span>
        {status && <span className="status">{status}</span>}
      </div>

      <div className="device-group" role="group" aria-label={t('canvasSizeAria')}>
        <button
          type="button"
          className={`device-btn${device === 'desktop' ? ' is-active' : ''}`}
          aria-pressed={device === 'desktop'}
          aria-label={t('desktop')}
          title={t('desktop')}
          onClick={() => handleDevice('desktop')}
        >
          <i className="fa-solid fa-desktop" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`device-btn${device === 'mobile' ? ' is-active' : ''}`}
          aria-pressed={device === 'mobile'}
          aria-label={t('mobile')}
          title={t('mobile')}
          onClick={() => handleDevice('mobile')}
        >
          <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" />
        </button>
      </div>

      <button onClick={handleSave} disabled={saving || !isLoaded} className="save">
        {saving ? commonT('saving') : commonT('save')}
      </button>
    </header>
  );
}
