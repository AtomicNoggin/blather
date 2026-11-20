'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { getTemplates, type Template } from '@/lib/api';

const GrapesJSEditor = dynamic(() => import('@/components/GrapesJSEditor'), {
  ssr: false,
  loading: () => <div className="p-8 text-center">Loading editor...</div>,
});

export default function Home() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState<Template | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string>('');
  const [reloadKey, setReloadKey] = useState(0);

  const loadTemplates = useCallback(async () => {
    try {
      setLoadingList(true);
      setListError('');
      const items = await getTemplates();
      setTemplates(items);
    } catch (err) {
      setListError(`Cannot reach backend: ${(err as Error).message}`);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  return (
    <main className="flex h-screen flex-col bg-gray-50">
      <header className="flex items-center justify-between border-b bg-white px-4 py-3">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Blather - GrapesJS Builder</h1>
          <p className="text-xs text-gray-500">MJML + ProseMirror (Next.js + Node backend)</p>
        </div>
        <button
          onClick={loadTemplates}
          className="rounded border px-3 py-1.5 text-sm hover:bg-gray-100"
        >
          Refresh templates
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 overflow-y-auto border-r bg-white p-3">
          <h2 className="mb-2 text-sm font-semibold text-gray-700">Templates</h2>
          {loadingList && <p className="text-xs text-gray-500">Loading...</p>}
          {listError && <p className="text-xs text-red-600">{listError}</p>}
          {!loadingList && templates.length === 0 && !listError && (
            <p className="text-xs text-gray-500">No templates yet.</p>
          )}
          <ul className="space-y-1">
            {templates.map(t => (
              <li key={t.id}>
                <button
                  onClick={() => setSelected(t)}
                  className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-gray-100 ${
                    selected?.id === t.id ? 'bg-indigo-50 text-indigo-700' : 'text-gray-800'
                  }`}
                >
                  <span className="block font-medium">{t.name}</span>
                  <span className="block text-xs text-gray-400">{t.category}</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            onClick={() => setSelected(null)}
            className="mt-3 w-full rounded border border-dashed px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            + New template
          </button>
        </aside>

        <section className="flex-1 overflow-hidden">
          <GrapesJSEditor
            key={selected ? `tpl-${selected.id}` : 'new'}
            templateId={selected?.id}
            templateName={selected?.name}
            initialValue={selected?.content ?? '<div>Select or create a template</div>'}
            onSaved={() => {
              setReloadKey(k => k + 1);
              loadTemplates();
            }}
          />
        </section>
      </div>
    </main>
  );
}
