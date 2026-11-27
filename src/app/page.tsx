'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from '@/i18n';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { updateEmailLocale } from '@/lib/emailMetadata';
import {
  createOfflineEmail,
  listOfflineEmails,
  loadOfflineEmail,
  type OfflineEmail,
  type SettingsRecord,
} from '@/lib/offlineEmails';
import { SAMPLE_MJML } from '../../packages/mjml-code-editor/src/sample';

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
  const emailsT = useTranslations('emails');
  const commonT = useTranslations('common');
  const locale = useLocale();
  const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const [email, setEmail] = useState<OfflineEmail | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [emails, setEmails] = useState<SettingsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const assetId = new URLSearchParams(window.location.search).get('email');
    if (assetId) void openEmail(assetId);
  }, []);

  useEffect(() => {
    if (email) return;
    let active = true;
    setLoading(true);
    setError('');
    listOfflineEmails()
      .then(records => {
        if (active) setEmails(records);
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [email]);

  const createEmail = () => {
    try {
      setIsNew(true);
      setEmail(
        createOfflineEmail(commonT('untitled'), locale, updateEmailLocale(SAMPLE_MJML, locale))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const openEmail = async (assetId: string) => {
    setLoading(true);
    setError('');
    try {
      const loaded = await loadOfflineEmail(assetId);
      setIsNew(false);
      setEmail(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const exitEmail = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('email') === email?.settings.assetId) {
      url.searchParams.delete('email');
      window.history.replaceState(window.history.state, '', url);
    }
    setEmail(null);
  };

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
          {email ? (
            <GrapesJSEditor
              key={email.settings.assetId}
              email={email}
              isNew={isNew}
              onExit={exitEmail}
            />
          ) : (
            <section className="email-list" aria-labelledby="email-list-heading">
              <div className="email-list-header">
                <h2 id="email-list-heading">{emailsT('heading')}</h2>
                <button type="button" className="save" onClick={createEmail} disabled={loading}>
                  {emailsT('newEmail')}
                </button>
              </div>
              <p>{emailsT('offlineNote')}</p>
              {error && <p role="alert">{emailsT('error', { message: error })}</p>}
              {loading ? (
                <p role="status">{emailsT('loading')}</p>
              ) : (
                <>
                  {!emails.length && !error && <p>{emailsT('empty')}</p>}
                  {emails.length > 0 && (
                    <div className="email-table-scroll">
                      <table className="email-table">
                        <thead>
                          <tr>
                            <th scope="col">{emailsT('name')}</th>
                            <th scope="col">{emailsT('created')}</th>
                            <th scope="col">{emailsT('lastUpdate')}</th>
                            <th scope="col">{emailsT('status')}</th>
                            <th scope="col">{emailsT('scheduled')}</th>
                            <th scope="col">{emailsT('opens')}</th>
                            <th scope="col">{emailsT('clickthroughs')}</th>
                            <th scope="col">{emailsT('unsubscribes')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {emails.map(record => (
                            <tr key={record.assetId}>
                              <td>
                                <div className="email-table-name">
                                  <a
                                    href={`?email=${encodeURIComponent(record.assetId)}`}
                                    className="email-name-link"
                                    aria-label={emailsT('open', {
                                      name: record.content.name || commonT('untitled'),
                                    })}
                                    onClick={event => {
                                      if (
                                        event.button !== 0 ||
                                        event.metaKey ||
                                        event.ctrlKey ||
                                        event.shiftKey ||
                                        event.altKey
                                      )
                                        return;
                                      event.preventDefault();
                                      void openEmail(record.assetId);
                                    }}
                                  >
                                    {record.content.name || commonT('untitled')}
                                  </a>
                                  <i
                                    className="fa-solid fa-cloud-arrow-down"
                                    role="img"
                                    title={emailsT('availableOffline')}
                                    aria-label={emailsT('availableOffline')}
                                  />
                                </div>
                              </td>
                              <td>
                                {record.createdAt && (
                                  <span className="email-table-date">
                                    <time dateTime={record.createdAt}>
                                      {dateTimeFormat.format(new Date(record.createdAt))}
                                    </time>
                                    <i className="fa-solid fa-user" aria-hidden="true" />
                                  </span>
                                )}
                              </td>
                              <td>
                                {record.updatedAt && (
                                  <span className="email-table-date">
                                    <time dateTime={record.updatedAt}>
                                      {dateTimeFormat.format(new Date(record.updatedAt))}
                                    </time>
                                    <i className="fa-solid fa-user" aria-hidden="true" />
                                  </span>
                                )}
                              </td>
                              <td>{emailsT('draft')}</td>
                              <td />
                              <td />
                              <td />
                              <td />
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </section>
      </div>
    </main>
  );
}
