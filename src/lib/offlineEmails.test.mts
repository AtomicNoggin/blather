import 'fake-indexeddb/auto';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createOfflineEmail,
  currentUserId,
  deleteMjmlVersion,
  listMjmlVersions,
  listOfflineEmails,
  loadOfflineEmail,
  saveEmailSettings,
  saveOfflineEmail,
} from './offlineEmails.ts';

const localValues = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => localValues.get(key) ?? null,
    setItem: (key: string, value: string) => localValues.set(key, value),
  },
});

afterEach(async () => {
  localValues.clear();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('blather');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion blocked'));
  });
});

test('creates ULID120 identities and persists the temporary local user', () => {
  localValues.set('blather-user-settings', JSON.stringify({ preference: 'keep' }));
  const email = createOfflineEmail('First', 'en', '<mjml>first</mjml>');
  const user = currentUserId();
  for (const id of [user, email.settings.assetId, email.settings.itemId, email.mjml.itemId]) {
    assert.match(id, /^[0-9A-HJKMNP-TV-Z]{34}$/);
  }
  assert.notEqual(email.settings.itemId, email.mjml.itemId);
  assert.equal(email.settings.created_by, user);
  assert.equal(email.settings.updated_by, user);
  assert.equal(email.mjml.created_by, user);
  assert.equal(JSON.parse(localValues.get('blather-user-settings')!).user_id, user);
  assert.equal(JSON.parse(localValues.get('blather-user-settings')!).preference, 'keep');
  localValues.set('blather-user-settings', '{"user_id":"invalid"}');
  assert.throws(currentUserId, /Invalid local user settings/);
});

test('creates ordered versions, loads a specific version, and limits the version list', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T10:00:00Z') });
  let email = createOfflineEmail('First', 'en', '<mjml>first</mjml>');
  email = await saveOfflineEmail(email);
  const first = email.mjml;
  email = await saveOfflineEmail({
    ...email,
    mjml: { ...email.mjml, content: '<mjml>second</mjml>' },
  });
  const second = email.mjml;
  assert.equal(second.version, first.version + 1);
  assert.equal(second.itemId, first.itemId);
  assert.deepEqual((await loadOfflineEmail(email.settings.assetId)).mjml, second);
  assert.deepEqual((await loadOfflineEmail(email.settings.assetId, first.version)).mjml, first);
  assert.deepEqual(await listMjmlVersions(email.settings.assetId, 1), [second]);
  assert.deepEqual(await listMjmlVersions(email.settings.assetId), [second, first]);
  assert.equal((await listOfflineEmails()).length, 1);
  await assert.rejects(listMjmlVersions(email.settings.assetId, 0), /positive integer/);
  await assert.rejects(loadOfflineEmail(email.settings.assetId, 999), /missing/);
});

test('settings save updates only the latest stored content, not older versions or unsaved body edits', async () => {
  let email = await saveOfflineEmail(createOfflineEmail('First', 'en', 'old body'));
  const first = email.mjml;
  email = await saveOfflineEmail({ ...email, mjml: { ...email.mjml, content: 'saved body' } });
  const settings = { ...email.settings, content: { ...email.settings.content, title: 'Subject' } };
  const saved = await saveEmailSettings(
    { settings, mjml: { ...email.mjml, content: 'unsaved body' } },
    source => `${source} + metadata`
  );
  assert.equal(saved.mjml.content, 'saved body + metadata');
  assert.equal(saved.mjml.version, email.mjml.version);
  assert.deepEqual(await listMjmlVersions(email.settings.assetId), [saved.mjml, first]);
  assert.equal((await loadOfflineEmail(email.settings.assetId)).settings.content.title, 'Subject');
  assert.equal(saved.settings.updated_by, currentUserId());
});

test('settings save creates an initial MJML version', async () => {
  const draft = createOfflineEmail('New', 'en', '<mjml>initial</mjml>');
  const saved = await saveEmailSettings(draft, () => {
    throw new Error('unexpected update');
  });
  assert.ok(saved.mjml.version > 0);
  assert.equal((await loadOfflineEmail(draft.settings.assetId)).mjml.content, draft.mjml.content);
});

test('rejects stale updates and rolls back failed settings transformations', async () => {
  const first = await saveOfflineEmail(createOfflineEmail('First', 'en', 'first'));
  const latest = await saveOfflineEmail({ ...first, mjml: { ...first.mjml, content: 'second' } });
  await assert.rejects(saveOfflineEmail(first), /newer version/);
  await assert.rejects(
    saveEmailSettings(first, source => source),
    /newer version/
  );
  await assert.rejects(
    saveEmailSettings(
      {
        ...latest,
        settings: { ...latest.settings, content: { ...latest.settings.content, name: 'Bad' } },
      },
      () => {
        throw new Error('Invalid metadata');
      }
    ),
    /Invalid metadata/
  );
  assert.deepEqual(await loadOfflineEmail(first.settings.assetId), latest);
});

test('rolls back both records on a unique item ID conflict', async () => {
  const first = await saveOfflineEmail(createOfflineEmail('First', 'en', 'first'));
  const other = createOfflineEmail('Other', 'en', 'second');
  other.settings.itemId = first.settings.itemId;
  await assert.rejects(saveOfflineEmail(other));
  assert.equal((await listOfflineEmails()).length, 1);
  assert.deepEqual(await listMjmlVersions(other.settings.assetId), []);
  assert.deepEqual(await loadOfflineEmail(first.settings.assetId), first);
});

test('only the creator can delete an older version; the latest cannot be deleted', async () => {
  const first = await saveOfflineEmail(createOfflineEmail('First', 'en', 'first'));
  localValues.clear();
  const latest = await saveOfflineEmail(first);
  assert.notEqual(first.mjml.created_by, latest.mjml.created_by);
  assert.equal(latest.settings.created_by, first.settings.created_by);
  assert.equal(latest.settings.updated_by, latest.mjml.created_by);
  await assert.rejects(deleteMjmlVersion(first.settings.assetId, first.mjml.version), /creator/);
  await assert.rejects(deleteMjmlVersion(first.settings.assetId, latest.mjml.version), /latest/);
  localValues.set('blather-user-settings', JSON.stringify({ user_id: first.mjml.created_by }));
  await deleteMjmlVersion(first.settings.assetId, first.mjml.version);
  assert.deepEqual(await listMjmlVersions(first.settings.assetId), [latest.mjml]);
});

test('requires users to delete the old database and leaves it untouched', async () => {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('blather', 2);
    request.onupgradeneeded = () => request.result.createObjectStore('legacy');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  await assert.rejects(listOfflineEmails(), /previous offline database must be deleted/);
  const old = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('blather', 2);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  assert.equal(old.version, 2);
  assert.equal(old.objectStoreNames.contains('legacy'), true);
  old.close();
});
