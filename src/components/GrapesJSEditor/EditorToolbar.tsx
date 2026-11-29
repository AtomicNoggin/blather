import { useEffect, useRef, useState } from 'react';
import { useTranslations } from '@/i18n';
import { useEditor } from './EditorContext';

export function SaveActions() {
  const t = useTranslations('emails');
  const commonT = useTranslations('common');
  const { handleSave, isLoaded, saving, loadingVersions } = useEditor();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div
      className="save-actions"
      ref={menuRef}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="save save-primary"
        disabled={!isLoaded || saving || loadingVersions}
        onClick={() => void handleSave()}
      >
        {saving ? commonT('saving') : t('saveChanges')}
      </button>
      <button
        type="button"
        className="save save-toggle"
        aria-label={t('saveOptions')}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!isLoaded || saving || loadingVersions}
        onClick={() => setOpen(value => !value)}
      >
        <i className="fa-solid fa-angle-down" aria-hidden="true" />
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
                void handleSave(true);
              }}
            >
              {t('saveAndClose')}
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

export function VersionSelector() {
  const t = useTranslations('emails');
  const { canEdit, saving, loadingVersions, versions, loadVersions, restoreVersion } = useEditor();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const format = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    fractionalSecondDigits: 3,
  });

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div
      className="version-menu"
      ref={menuRef}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="btn"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!canEdit || saving || loadingVersions}
        onClick={() => {
          if (!open) {
            setAll(false);
            void loadVersions(false);
          }
          setOpen(value => !value);
        }}
      >
        {t('versions')} <i className="fa-solid fa-angle-down" aria-hidden="true" />
      </button>
      {open && (
        <ul className="theme-list version-list" role="menu">
          {!loadingVersions && versions.length === 0 && (
            <li className="version-empty">{t('noVersions')}</li>
          )}
          {versions.map(version => (
            <li key={version.version} role="none">
              <button
                type="button"
                role="menuitem"
                className="theme-option"
                disabled={loadingVersions}
                onClick={() => {
                  setOpen(false);
                  void restoreVersion(version.version);
                }}
              >
                {format.format(new Date(version.version))}
              </button>
            </li>
          ))}
          {!all && (
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="theme-option"
                disabled={loadingVersions}
                onClick={() => {
                  setAll(true);
                  void loadVersions(true);
                }}
              >
                {t('viewAllVersions')}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function EditorToolbar() {
  const t = useTranslations('editor');
  const { device, handleDevice, handleUndo, handleRedo, isLoaded, saving, loadingVersions } =
    useEditor();
  return (
    <div className="editor-toolbar">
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
      <div className="history-actions">
        <button
          type="button"
          className="device-btn"
          aria-label={t('undo')}
          title={t('undo')}
          disabled={!isLoaded || saving || loadingVersions}
          onClick={handleUndo}
        >
          <i className="fa-solid fa-rotate-left" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="device-btn"
          aria-label={t('redo')}
          title={t('redo')}
          disabled={!isLoaded || saving || loadingVersions}
          onClick={handleRedo}
        >
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
