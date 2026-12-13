'use client';

export interface OfflineOutboxRecord {
  id: string;
  endpoint: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

const DB_NAME = 'fuelverse_offline_db';
const STORE_NAME = 'outbox';

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function enqueueOfflineRecord(endpoint: string, payload: Record<string, unknown>): Promise<OfflineOutboxRecord> {
  const db = await openOutboxDb();
  const record: OfflineOutboxRecord = {
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    endpoint,
    payload: { ...payload, entrySource: 'OFFLINE_SYNC', clientIdempotencyKey: `idem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    createdAt: new Date().toISOString(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save offline record.'));
  });
  db.close();
  return record;
}

export async function listOfflineRecords(): Promise<OfflineOutboxRecord[]> {
  try {
    const db = await openOutboxDb();
    const rows = await new Promise<OfflineOutboxRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineOutboxRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

export async function removeOfflineRecord(id: string): Promise<void> {
  const db = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
