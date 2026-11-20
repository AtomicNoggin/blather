'use client';

import { useEffect, useRef, useState } from 'react';
import grapesjs from 'grapesjs';
import 'grapesjs-preset-webpage';
import 'grapesjs-mjml';
import 'grapesjs-prosemirror';
import { createTemplate, updateTemplate } from '@/lib/api';

interface GjsInstance {
  setComponents(html: string): void;
  getHtml(): string;
}

interface GrapesJSEditorProps {
  templateId?: number;
  templateName?: string;
  initialValue?: string;
  onSaved?: () => void;
}

export default function GrapesJSEditor({
  templateId,
  templateName = 'Untitled',
  initialValue,
  onSaved,
}: GrapesJSEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<GjsInstance | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    if (editorRef.current && !instanceRef.current) {
      const editor = grapesjs.init({
        container: editorRef.current,
        height: 'calc(100vh - 220px)',
        storageManager: false,
        plugins: ['gjs-preset-webpage', 'gjs-mjml', 'gjs-prosemirror'],
      }) as unknown as GjsInstance;

      instanceRef.current = editor;
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    const editor = instanceRef.current;
    if (editor && typeof initialValue === 'string') {
      editor.setComponents(initialValue);
    }
  }, [initialValue, isLoaded]);

  const handleSave = async () => {
    const editor = instanceRef.current;
    if (!editor) return;
    setSaving(true);
    setStatus('');
    try {
      const content = editor.getHtml();
      if (templateId) {
        await updateTemplate(templateId, { content });
        setStatus(`Saved template #${templateId}`);
      } else {
        const created = await createTemplate({
          name: templateName || 'Untitled',
          content,
        });
        setStatus(`Created template #${created.id}`);
      }
      onSaved?.();
    } catch (err) {
      setStatus(`Error: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between bg-white border-b px-4 py-2">
        <span className="text-sm text-gray-600">{templateName}</span>
        <div className="flex items-center gap-3">
          {status && <span className="text-xs text-gray-500">{status}</span>}
          <button
            onClick={handleSave}
            disabled={saving || !isLoaded}
            className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
      {!isLoaded && <div className="p-8 text-center">Loading GrapesJS Editor...</div>}
      <div id="gjs" ref={editorRef} />
    </div>
  );
}
