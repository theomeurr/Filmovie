// Stockage local : IndexedDB, un seul magasin "discs". Les affiches sont gardées en data URL.
const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open('filmovie', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('discs', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

let dbPromise;
async function run(mode, fn) {
  const db = await (dbPromise ??= open());
  return new Promise((resolve, reject) => {
    const tx = db.transaction('discs', mode);
    const req = fn(tx.objectStore('discs'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const allDiscs = () => run('readonly', (s) => s.getAll());
export const saveDisc = (disc) => run('readwrite', (s) => s.put(disc));
export const deleteDisc = (id) => run('readwrite', (s) => s.delete(id));
export const saveMany = (discs) => run('readwrite', (s) => { discs.forEach((d) => s.put(d)); });
