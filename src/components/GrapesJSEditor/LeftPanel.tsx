import { TABS } from './constants';
import { useEditor } from './EditorContext';

// Tabbed structure sidebar. Each tab toggles visibility of a persistent mount
// div that GrapesJS populates once (Blocks/Layers managers are appended to the
// DOM at init, so we keep the nodes mounted and just hide the inactive panel).
export function LeftPanel() {
  const { tab, setTab } = useEditor();
  return (
    <aside className="gjs-left" aria-label="Structure">
      <div className="gjs-tabs" role="tablist">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`gjs-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={t.mount}
            className={`gjs-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {TABS.map(t => (
        <div
          key={t.id}
          id={t.mount}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`gjs-tab-${t.id}`}
          className="gjs-mount"
          hidden={tab !== t.id}
        />
      ))}
    </aside>
  );
}
