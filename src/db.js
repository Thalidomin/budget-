// Stockage local (IndexedDB). Rien ne quitte l'appareil.
const NAME = 'budget';
const VERSION = 1;
const KEYS = { accounts: 'id', categories: 'id', plans: 'month', operations: 'id', rules: 'id', meta: 'key' };
let dbPromise;

export function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [store, keyPath] of Object.entries(KEYS)) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(stores, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    result = fn(tx);
  });
}

export async function getAll(store) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const put = (store, obj) => run([store], 'readwrite', tx => { tx.objectStore(store).put(obj); });
export const putMany = (store, objs) => run([store], 'readwrite', tx => { const s = tx.objectStore(store); for (const o of objs) s.put(o); });
export const del = (store, key) => run([store], 'readwrite', tx => { tx.objectStore(store).delete(key); });

export function replaceAll(data) {
  const stores = Object.keys(KEYS);
  return run(stores, 'readwrite', tx => {
    for (const s of stores) {
      const os = tx.objectStore(s);
      os.clear();
      for (const o of data[s] || []) os.put(o);
    }
  });
}
