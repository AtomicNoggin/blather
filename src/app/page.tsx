'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from '@/i18n';
import { ThemeSwitch } from '@/components/ThemeSwitch';

const GrapesJSEditor = dynamic(() => import('@/components/GrapesJSEditor'), {
  ssr: false,
  loading: () => {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const t = useTranslations('common');
    return <div className="centered-note">{t('loadingEditor')}</div>;
  },
});

export default function Home() {
  const t = useTranslations('app');
  const commonT = useTranslations('common');

  return (
    <main className="page">
      <header className="app-header">
        <div>
          <h1 className="app-title">{t('title')}</h1>
          <p className="app-subtitle">{t('subtitle')}</p>
        </div>
        <ThemeSwitch />
      </header>

      <div className="app-body">
        <section className="editor-area">
          {/* No initialValue: the editor falls back to the shared SAMPLE_MJML starter. */}
          <GrapesJSEditor templateName={commonT('untitled')} />
        </section>
      </div>
    </main>
  );
}
