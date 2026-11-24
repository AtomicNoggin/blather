'use client';

import dynamic from 'next/dynamic';
import { ThemeSwitch } from '@/components/ThemeSwitch';

const GrapesJSEditor = dynamic(() => import('@/components/GrapesJSEditor'), {
  ssr: false,
  loading: () => <div className="centered-note">Loading editor…</div>,
});

export default function Home() {
  return (
    <main className="page">
      <header className="app-header">
        <div>
          <h1 className="app-title">Blather - GrapesJS Builder</h1>
          <p className="app-subtitle">MJML + ProseMirror (Next.js + Node backend)</p>
        </div>
        <ThemeSwitch />
      </header>

      <div className="app-body">
        <section className="editor-area">
          {/* No initialValue: the editor falls back to the shared SAMPLE_MJML starter. */}
          <GrapesJSEditor templateName="Untitled" />
        </section>
      </div>
    </main>
  );
}
