import type { LocalVaultEntry } from '../types/voter';

const DB_NAME = 'nid_api_local_vault_v1';
const STORE_NAME = 'db_files';
const DB_VERSION = 1;

interface StoredVaultRecord extends LocalVaultEntry {
  buffer?: ArrayBuffer;
  opfsKey?: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open local vault'));
  });
}

async function tryWriteOpfs(key: string, buffer: ArrayBuffer): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return false;
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(key, { create: true });
    const writable = await handle.createWritable();
    await writable.write(buffer);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

async function tryReadOpfs(key: string): Promise<ArrayBuffer | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(key);
    const file = await handle.getFile();
    return await file.arrayBuffer();
  } catch {
    return null;
  }
}

async function tryDeleteOpfs(key: string): Promise<void> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(key);
  } catch {
    // ignore missing OPFS entry
  }
}

export async function listVaultEntries(): Promise<LocalVaultEntry[]> {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredVaultRecord[]) || [];
        const entries: LocalVaultEntry[] = rows
          .map(({ id, name, sizeBytes, savedAt }) => ({ id, name, sizeBytes, savedAt }))
          .sort((a, b) => b.savedAt - a.savedAt);
        resolve(entries);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function findCachedVaultEntryByName(
  filename: string,
): Promise<LocalVaultEntry | null> {
  const target = filename.trim().toLowerCase();
  if (!target) return null;
  const entries = await listVaultEntries();
  return (
    entries.find((e) => e.name.trim().toLowerCase() === target) ?? null
  );
}

export async function saveToVault(name: string, buffer: ArrayBuffer): Promise<LocalVaultEntry> {
  const id = `vault_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const opfsKey = `${id}_${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const savedInOpfs = await tryWriteOpfs(opfsKey, buffer);

  const db = await openVaultDb();
  const entry: StoredVaultRecord = {
    id,
    name,
    sizeBytes: buffer.byteLength,
    savedAt: Date.now(),
    ...(savedInOpfs ? { opfsKey } : { buffer }),
  };

  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(entry);
    req.onsuccess = () =>
      resolve({
        id: entry.id,
        name: entry.name,
        sizeBytes: entry.sizeBytes,
        savedAt: entry.savedAt,
      });
    req.onerror = () => reject(req.error ?? new Error('Failed to save to local vault'));
    tx.oncomplete = () => db.close();
  });
}

export async function loadBufferFromVault(
  id: string,
): Promise<{ name: string; buffer: ArrayBuffer } | null> {
  const db = await openVaultDb();
  const rec = await new Promise<StoredVaultRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as StoredVaultRecord | undefined);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });

  if (!rec) return null;
  if (rec.opfsKey) {
    const opfsBuf = await tryReadOpfs(rec.opfsKey);
    if (opfsBuf) return { name: rec.name, buffer: opfsBuf };
  }
  if (rec.buffer) {
    return { name: rec.name, buffer: rec.buffer };
  }
  return null;
}

export async function deleteVaultEntry(id: string): Promise<void> {
  const db = await openVaultDb();
  const rec = await new Promise<StoredVaultRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as StoredVaultRecord | undefined);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });

  if (rec?.opfsKey) {
    await tryDeleteOpfs(rec.opfsKey);
  }

  const db2 = await openVaultDb();
  return await new Promise((resolve, reject) => {
    const tx = db2.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db2.close();
  });
}

export async function clearAllVaultEntries(): Promise<void> {
  const entries = await listVaultEntries();
  for (const entry of entries) {
    await deleteVaultEntry(entry.id);
  }
}
