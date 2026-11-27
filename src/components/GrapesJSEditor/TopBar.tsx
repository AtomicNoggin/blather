import { useEffect, useRef, useState } from 'react';
import { useTranslations } from '@/i18n';
import { useEditor } from './EditorContext';
import { SaveActions } from './EditorToolbar';
import type { EditorMode } from './types';

function ModeMenu() {
  const t = useTranslations('editor');
  const emailT = useTranslations('emails');
  const {
    mode,
    handleMode,
    saving,
    loadingVersions,
    isLoaded,
    showSettings,
    openSettings,
    canEdit,
  } = useEditor();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const MODE_OPTIONS: { id: EditorMode | 'advanced'; label: string; icon: string }[] = [
    { id: 'basic', label: t('modes.basic'), icon: 'fa-paintbrush' },
    { id: 'advanced', label: t('modes.advanced'), icon: 'fa-pen-ruler' },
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

  const currentIcon = showSettings
    ? 'fa-gear'
    : (MODE_OPTIONS.find(o => o.id === mode)?.icon ?? MODE_OPTIONS[0].icon);

  return (
    <div className="theme-menu mode-menu" ref={wrapRef}>
      <button
        type="button"
        ref={btnRef}
        className="theme-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('modeAria')}
        disabled={saving || loadingVersions || !isLoaded}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        <i className={`fa-solid ${currentIcon} theme-toggle-icon`} aria-hidden="true" />
        <i className="fa-solid fa-angle-down theme-caret" aria-hidden="true" />
      </button>

      {open && (
        <ul className="theme-list" role="menu">
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className="theme-option"
              onClick={() => {
                setOpen(false);
                btnRef.current?.focus();
                openSettings();
              }}
            >
              <i className="fa-solid fa-gear theme-option-icon" aria-hidden="true" />
              <span>{emailT('settings')}</span>
            </button>
          </li>
          <li role="separator" className="mode-menu-separator" />
          {MODE_OPTIONS.map(opt => (
            <li role="none" key={opt.id}>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={mode === opt.id}
                className="theme-option"
                disabled={!canEdit || opt.id === 'advanced'}
                onClick={() => {
                  if (opt.id !== 'advanced') choose(opt.id);
                }}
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
  const emailT = useTranslations('emails');
  const { settings, status, device, handleDevice, saving, loadingVersions, onExit, showSettings } =
    useEditor();
  return (
    <header className="topbar">
      <div className="topbar-info">
        <button
          type="button"
          className="topbar-back"
          aria-label={emailT('backToEmails')}
          onClick={onExit}
          disabled={saving || loadingVersions}
        >
          <span aria-hidden="true">&lt;</span> {emailT('back')}
        </button>
        <ModeMenu />
        <span className="filename">{settings.name || commonT('untitled')}</span>
        <span className="status" role="status">
          {status}
        </span>
      </div>

      <div
        className="device-group"
        role="group"
        aria-label={t('canvasSizeAria')}
        hidden={showSettings}
      >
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

      {showSettings && <SaveActions />}
    </header>
  );
}
