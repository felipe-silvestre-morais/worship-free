// Media store for images, videos, music and the church logo.
//
// Files are kept in the browser's IndexedDB (works in the browser and in the Tauri webviews),
// keyed by a hash of their content so the same file is only stored once (PRODUCT_PLAN.md §11.2).
// Both the operator and output windows read from the same database.

import { guessMediaType } from "./mediaType";

export interface MediaInfo {
  id: string;
  name: string;
  type: string;
  size: number;
}

interface MediaRecord extends MediaInfo {
  blob: Blob;
  createdAt: string;
}

const DB_NAME = "worshipfree-media";
const KNOWN_TYPE = /^(image|video|audio|font)\/[a-z0-9.+-]+$/;
const STORE = "media";

let dbPromise: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = action(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

async function contentId(file: Blob): Promise<string> {
  // crypto.subtle only exists on secure origins (https or localhost).
  if (!crypto.subtle) return crypto.randomUUID().replace(/-/g, "");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Store a file and return its id. Storing the same file twice returns the same id. */
export async function putMedia(file: File): Promise<MediaInfo> {
  const id = await contentId(file);
  // Some files arrive without a type (or a generic one): work it out, or backups would leave them out.
  let type = file.type;
  let blob: Blob = file;
  if (!KNOWN_TYPE.test(type)) {
    type = guessMediaType(new Uint8Array(await file.slice(0, 512).arrayBuffer()), file.name) || type;
    if (type !== file.type) blob = new Blob([file], { type });
  }
  const info: MediaInfo = { id, name: file.name, type, size: file.size };
  await run("readwrite", (store) => store.put({ ...info, blob, createdAt: new Date().toISOString() } satisfies MediaRecord));
  announceAdded(id);
  return info;
}

/** Store a file under the id it had on another computer (ids are content hashes). Skips files already here. */
export async function putMediaWithId(info: Omit<MediaInfo, "size">, blob: Blob): Promise<void> {
  const exists = await run<IDBValidKey | undefined>("readonly", (store) => store.getKey(info.id));
  if (exists !== undefined) return;
  await run("readwrite", (store) =>
    store.put({ ...info, size: blob.size, blob, createdAt: new Date().toISOString() } satisfies MediaRecord),
  );
  announceAdded(info.id);
}

export async function getMediaBlob(id: string): Promise<Blob | undefined> {
  const record = await run<MediaRecord | undefined>("readonly", (store) => store.get(id));
  return record?.blob;
}

export async function listMedia(): Promise<MediaInfo[]> {
  const records = await run<MediaRecord[]>("readonly", (store) => store.getAll());
  return records.map(({ id, name, type, size }) => ({ id, name, type, size }));
}

export async function deleteMedia(id: string): Promise<void> {
  await run("readwrite", (store) => store.delete(id));
  urlCache.delete(id);
}

// Object URLs, cached per window so each file is read once.
const urlCache = new Map<string, Promise<string | undefined>>();

export function getMediaUrl(id: string): Promise<string | undefined> {
  let url = urlCache.get(id);
  if (!url) {
    const promise = getMediaBlob(id)
      .then((blob) => (blob ? URL.createObjectURL(blob) : undefined))
      .catch(() => undefined)
      .then((result) => {
        // Don't remember a missing file: it may be added later (ids are content hashes, so adding
        // the same picture again, e.g. after an import that lacked it, brings back the same id).
        if (!result && urlCache.get(id) === promise) urlCache.delete(id);
        return result;
      });
    url = promise;
    urlCache.set(id, url);
  }
  return url;
}

// "A file was added": within this window and to the others (the projector, the stage view), so a
// picture that was missing appears without restarting.
const addedListeners = new Set<(id: string) => void>();
const channel = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("worshipfree-media");

function mediaArrived(id: string) {
  // A window that had already read this id keeps its URL; one that found nothing reads it again.
  for (const listener of addedListeners) listener(id);
}

if (channel) channel.onmessage = (e: MessageEvent) => typeof e.data === "string" && mediaArrived(e.data);

function announceAdded(id: string) {
  mediaArrived(id);
  channel?.postMessage(id);
}

/** Call `listener` with the id of each file added from now on, in any window. Returns a function that stops it. */
export function onMediaAdded(listener: (id: string) => void): () => void {
  addedListeners.add(listener);
  return () => addedListeners.delete(listener);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
