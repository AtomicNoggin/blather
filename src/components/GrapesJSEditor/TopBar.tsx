import { useEditor } from './EditorContext';

export function TopBar() {
  const { templateName, status, device, handleDevice, saving, isLoaded, handleSave } = useEditor();
  return (
    <header className="gjs-topbar">
      <div className="gjs-topbar-info">
        <span className="gjs-tplname">{templateName}</span>
        {status && <span className="gjs-status">{status}</span>}
      </div>

      <div className="gjs-device-group" role="group" aria-label="Canvas size">
        <button
          type="button"
          className={`gjs-device-btn${device === 'desktop' ? ' is-active' : ''}`}
          aria-pressed={device === 'desktop'}
          aria-label="Desktop preview"
          title="Desktop preview"
          onClick={() => handleDevice('desktop')}
        >
          <i className="fa-solid fa-desktop" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`gjs-device-btn${device === 'mobile' ? ' is-active' : ''}`}
          aria-pressed={device === 'mobile'}
          aria-label="Mobile preview"
          title="Mobile preview"
          onClick={() => handleDevice('mobile')}
        >
          <i className="fa-solid fa-mobile-screen-button" aria-hidden="true" />
        </button>
      </div>

      <button onClick={handleSave} disabled={saving || !isLoaded} className="gjs-save">
        {saving ? 'Saving…' : 'Save'}
      </button>
    </header>
  );
}
