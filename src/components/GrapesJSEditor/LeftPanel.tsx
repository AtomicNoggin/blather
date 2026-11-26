import { useTranslations } from '@/i18n';
import { useEditor } from './EditorContext';
import { TABS } from './constants';

// Tabbed structure sidebar. Each tab toggles visibility of a persistent mount
// div that GrapesJS populates once (Blocks/Layers managers are appended to the
// DOM at init, so we keep the nodes mounted and just hide the inactive panel).
export function LeftPanel() {
  const t = useTranslations('editor.panels');
  const { tab, setTab } = useEditor();

  const tabs = TABS.map(tab => ({
    ...tab,
    label: t(tab.id as 'blocks' | 'layers'),
  }));

  return (
    <aside className="left" aria-label="Structure">
      <div className="tabs" role="tablist">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={t.mount}
            className={`tab${tab === t.id ? ' is-active' : ''}`}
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
          aria-labelledby={`tab-${t.id}`}
          className="mount"
          hidden={tab !== t.id}
        />
      ))}
    </aside>
  );
}
