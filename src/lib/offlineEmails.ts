import { getUlid } from 'c32-utils';

export interface EmailSettings {
  name: string;
  title: string;
  summary: string;
  summaryImage: string;
  locale: string;
}

interface EmailRecordBase {
  assetId: string;
  itemId: string;
}

export interface SettingsRecord extends EmailRecordBase {
  type: 'settings';
  content: EmailSettings;
  created_by: string;
  updated_by: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MjmlRecord extends EmailRecordBase {
  type: 'mjml';
  content: string;
  created_by: string;
  version: number;
}

export interface OfflineEmail {
  settings: SettingsRecord;
  mjml: MjmlRecord;
}

const DATABASE = 'blather';
const SETTINGS = 'emailSettings';
const VERSIONS = 'mjmlVersions';
const USER_SETTINGS = 'blather-user-settings';

// Temporary local identity until authentication supplies the current user.
export function currentUserId(): string {
  const raw = localStorage.getItem(USER_SETTINGS);
  const value: unknown = raw === null ? {} : JSON.parse(raw);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid local user settings');
  }
  const existing = 'user_id' in value ? value.user_id : undefined;
  if (existing !== undefined && existing !== null) {
    if (typeof existing !== 'string' || !/^[0-9A-HJKMNP-TV-Z]{34}$/.test(existing)) {
      throw new Error('Invalid local user settings');
    }
    return existing;
  }
  const user_id = getUlid({ extra: true });
  localStorage.setItem(USER_SETTINGS, JSON.stringify({ ...value, user_id }));
  return user_id;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 3);
    let blocked = false;
    let outdated = false;
    request.onupgradeneeded = event => {
      if (event.oldVersion !== 0) {
        outdated = true;
        request.transaction!.abort();
        return;
      }
      const settings = request.result.createObjectStore(SETTINGS, { keyPath: 'assetId' });
      settings.createIndex('itemId', 'itemId', { unique: true });
      request.result.createObjectStore(VERSIONS, { keyPath: ['assetId', 'version'] });
    };
    request.onerror = () =>
      reject(
        outdated
          ? new Error('The previous offline database must be deleted before using this version')
          : (request.error ?? new Error('Unable to open IndexedDB'))
      );
    request.onblocked = () => {
      blocked = true;
      reject(new Error('IndexedDB upgrade is blocked by another open tab'));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function versionRange(assetId: string): IDBKeyRange {
  return IDBKeyRange.bound([assetId, 0], [assetId, Number.MAX_SAFE_INTEGER]);
}

function latestVersion(
  store: IDBObjectStore,
  assetId: string
): IDBRequest<IDBCursorWithValue | null> {
  return store.openCursor(versionRange(assetId), 'prev');
}

export function createOfflineEmail(name: string, locale: string, mjml: string): OfflineEmail {
  const assetId = getUlid({ extra: true });
  const user = currentUserId();
  return {
    settings: {
      assetId,
      itemId: getUlid({ extra: true }),
      type: 'settings',
      content: { name, title: '', summary: '', summaryImage: '', locale },
      created_by: user,
      updated_by: user,
      createdAt: new Date().toISOString(),
    },
    mjml: {
      assetId,
      itemId: getUlid({ extra: true }),
      type: 'mjml',
      content: mjml,
      created_by: user,
      version: 0,
    },
  };
}

function validateEmail(email: OfflineEmail): void {
  if (
    email.settings.assetId !== email.mjml.assetId ||
    email.settings.itemId === email.mjml.itemId
  ) {
    throw new Error('Email records must share an asset ID and have distinct item IDs');
  }
}

/**
 * Persist settings and either create a version or update only the latest
 * version's metadata. The updater runs synchronously inside the transaction.
 */
async function writeEmail(
  email: OfflineEmail,
  updateLatest?: (source: string) => string
): Promise<OfflineEmail> {
  validateEmail(email);
  const user = currentUserId();
  const db = await openDatabase();
  try {
    const transaction = db.transaction([SETTINGS, VERSIONS], 'readwrite');
    const done = transactionDone(transaction);
    const settingsStore = transaction.objectStore(SETTINGS);
    const versions = transaction.objectStore(VERSIONS);
    const settingsRequest = settingsStore.get(email.settings.assetId);
    const latestRequest = latestVersion(versions, email.settings.assetId);
    let result: OfflineEmail | undefined;
    let writeError: unknown;
    latestRequest.onsuccess = () => {
      try {
        const existing = settingsRequest.result as SettingsRecord | undefined;
        const latest = latestRequest.result?.value as MjmlRecord | undefined;
        if (!!existing !== !!latest) throw new Error('Email is missing one or more records');
        if (
          latest &&
          (latest.version !== email.mjml.version || latest.itemId !== email.mjml.itemId)
        ) {
          throw new Error('The email has a newer version; reload before saving');
        }
        if (!latest && email.mjml.version !== 0) {
          throw new Error('The email no longer exists');
        }
        if (existing && existing.itemId !== email.settings.itemId) {
          throw new Error('The email settings item does not match');
        }
        const now = Date.now();
        const settings: SettingsRecord = {
          ...email.settings,
          created_by: existing?.created_by ?? user,
          createdAt: existing?.createdAt ?? email.settings.createdAt,
          updated_by: user,
          updatedAt: new Date(now).toISOString(),
        };
        const mjml: MjmlRecord =
          latest && updateLatest
            ? { ...latest, content: updateLatest(latest.content) }
            : {
                ...email.mjml,
                version: Math.max(now, (latest?.version ?? 0) + 1),
                created_by: user,
              };
        settingsStore.put(settings);
        versions.put(mjml);
        result = { settings, mjml };
      } catch (error) {
        writeError = error;
        transaction.abort();
      }
    };
    try {
      await done;
    } catch (error) {
      throw writeError ?? error;
    }
    if (!result) throw new Error('Email save did not complete');
    return result;
  } finally {
    db.close();
  }
}

export function saveOfflineEmail(email: OfflineEmail): Promise<OfflineEmail> {
  return writeEmail(email);
}

export function saveEmailSettings(
  email: OfflineEmail,
  updateLatest: (source: string) => string
): Promise<OfflineEmail> {
  return writeEmail(email, updateLatest);
}

export async function listOfflineEmails(): Promise<SettingsRecord[]> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(SETTINGS, 'readonly');
    const done = transactionDone(transaction);
    const request = transaction.objectStore(SETTINGS).getAll();
    await done;
    return request.result as SettingsRecord[];
  } finally {
    db.close();
  }
}

export async function listMjmlVersions(assetId: string, limit?: number): Promise<MjmlRecord[]> {
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new Error('Version limit must be a positive integer');
  }
  const db = await openDatabase();
  try {
    const transaction = db.transaction(VERSIONS, 'readonly');
    const done = transactionDone(transaction);
    const request = latestVersion(transaction.objectStore(VERSIONS), assetId);
    const records: MjmlRecord[] = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      records.push(cursor.value as MjmlRecord);
      if (limit === undefined || records.length < limit) cursor.continue();
    };
    await done;
    return records;
  } finally {
    db.close();
  }
}

export async function loadOfflineEmail(assetId: string, version?: number): Promise<OfflineEmail> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction([SETTINGS, VERSIONS], 'readonly');
    const done = transactionDone(transaction);
    const settings = transaction.objectStore(SETTINGS).get(assetId);
    const versions = transaction.objectStore(VERSIONS);
    const mjml =
      version === undefined ? latestVersion(versions, assetId) : versions.get([assetId, version]);
    await done;
    const record =
      version === undefined ? (mjml.result as IDBCursorWithValue | null)?.value : mjml.result;
    if (!settings.result || !record) {
      throw new Error(`Email ${assetId} is missing one or more records`);
    }
    return { settings: settings.result as SettingsRecord, mjml: record as MjmlRecord };
  } finally {
    db.close();
  }
}

export async function deleteMjmlVersion(assetId: string, version: number): Promise<void> {
  const user = currentUserId();
  const db = await openDatabase();
  try {
    const transaction = db.transaction(VERSIONS, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(VERSIONS);
    const requested = store.get([assetId, version]);
    const latest = latestVersion(store, assetId);
    let deleteError: unknown;
    latest.onsuccess = () => {
      try {
        const record = requested.result as MjmlRecord | undefined;
        const newest = latest.result?.value as MjmlRecord | undefined;
        if (!record || !newest) throw new Error('MJML version not found');
        if (newest.version === version) throw new Error('The latest version cannot be deleted');
        if (record.created_by !== user) throw new Error('Only the creator can delete this version');
        store.delete([assetId, version]);
      } catch (error) {
        deleteError = error;
        transaction.abort();
      }
    };
    try {
      await done;
    } catch (error) {
      throw deleteError ?? error;
    }
  } finally {
    db.close();
  }
}
