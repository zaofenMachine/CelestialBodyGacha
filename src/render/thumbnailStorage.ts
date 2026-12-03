const STORE = 'thumbnails';
const DISK_LIMIT = 600;
let connection: Promise<IDBDatabase | null> | undefined;

function database(): Promise<IDBDatabase | null> {
  if (!connection) {
    connection = new Promise(resolve => {
      let blocked = false;
      const open = indexedDB.open('celestial-thumbnail-cache', 1);
      open.onupgradeneeded = () => {
        const store = open.result.createObjectStore(STORE, { keyPath: 'key' });
        store.createIndex('written', 'written');
      };
      open.onsuccess = () => {
        const db = open.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        if (blocked) connection = Promise.resolve(db);
        resolve(db);
      };
      open.onerror = () => resolve(null);
      open.onblocked = () => { blocked = true; resolve(null); };
    });
  }
  return connection;
}

export async function readThumbnail(key: string): Promise<Blob | undefined> {
  try {
    const db = await database();
    if (!db) return;
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const read = db.transaction(STORE).objectStore(STORE).get(key);
      read.onsuccess = () => resolve(read.result?.blob);
      read.onerror = () => reject(read.error);
    });
  } catch { return undefined; }
}

export async function writeThumbnail(key: string, blob: Blob): Promise<void> {
  try {
    const db = await database();
    if (!db) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.put({ key, blob, written: Date.now() });
      const count = store.count();
      count.onsuccess = () => {
        let excess = count.result - DISK_LIMIT;
        if (excess <= 0) return;
        const cursor = store.index('written').openKeyCursor();
        cursor.onsuccess = () => {
          if (!cursor.result) return;
          store.delete(cursor.result.primaryKey);
          if (--excess > 0) cursor.result.continue();
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch { /* Rendering also works in a private session or when the storage quota is full. */ }
}
