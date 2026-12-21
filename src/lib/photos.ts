/**
 * Photos kept on this device for the photo frame, in IndexedDB. They never
 * leave the browser and are not part of a design's link. Each is shrunk to at
 * most 2560 pixels on its longer side when added.
 */

export interface Photo {
  id: string;
  blob: Blob;
  added: number;
}

const STORE = 'photos';
/** Fired on window whenever photos are added or removed. */
export const CHANGED = 'ac:photos';
export const MAX_PHOTOS = 300;

let opened: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('airclock', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => {
      opened = null;
      reject(r.error);
    };
  });
  return opened;
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Every photo, oldest first. Empty when storage is not available. */
export async function list(): Promise<Photo[]> {
  try {
    const all = await run<Photo[]>('readonly', (s) => s.getAll());
    return all.sort((a, b) => a.added - b.added);
  } catch {
    return [];
  }
}

async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 1.5e6) {
    bmp.close();
    return file;
  }
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.86));
}

/** Adds pictures; returns how many were added. Files that are not pictures are skipped. */
export async function add(files: Iterable<File>): Promise<number> {
  const have = (await list()).length;
  let n = 0;
  for (const f of files) {
    if (have + n >= MAX_PHOTOS) break;
    if (!f.type.startsWith('image/')) continue;
    try {
      const blob = await shrink(f);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await run('readwrite', (s) => s.put({ id, blob, added: Date.now() + n } satisfies Photo));
      n++;
    } catch {
      // A picture the browser cannot read.
    }
  }
  if (n) {
    // Ask the browser to keep them when space runs low.
    navigator.storage?.persist?.().catch(() => {});
    dispatchEvent(new Event(CHANGED));
  }
  return n;
}

export async function remove(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
  dispatchEvent(new Event(CHANGED));
}

export async function clear(): Promise<void> {
  await run('readwrite', (s) => s.clear());
  dispatchEvent(new Event(CHANGED));
}
