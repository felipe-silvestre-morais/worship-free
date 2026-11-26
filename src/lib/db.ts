// The library database: songs, playlists, themes and the rest, one row each, in IndexedDB.
//
// IndexedDB has no small size limit (it may use a good share of the free disk), works the same in
// the desktop app and in a browser, and is where pictures and videos already live (media.ts).
// Only what changed is written: a song edit writes that one song, not the whole library.
//
// Everything that touches the database is in this file, so it could move to SQLite one day
// without changing the rest of the app.

import { t } from "../i18n/core";
import type { ChurchProfile, LibrarySlide, Playlist, ServiceTemplate, Song, SongList, SongUse, Theme } from "./types";

/** What is kept between runs. */
export interface StoredData {
  songs: Song[];
  playlists: Playlist[];
  themes: Theme[];
  slideLibrary: LibrarySlide[];
  templates: ServiceTemplate[];
  songLists: SongList[];
  songUsage: SongUse[];
  activePlaylistId: string;
  church: ChurchProfile;
  remotePin: string;
  /** Language of the app's own words, e.g. "de" (see i18n/core.ts). */
  language: string;
}

/** Lists stored one row per entry (each has an id). Their order is kept separately. */
export const TABLES = ["songs", "playlists", "themes", "slideLibrary", "templates", "songLists"] as const;
type Table = (typeof TABLES)[number];

/** Single values, kept in the "meta" table under their own name. */
const VALUES = ["songUsage", "activePlaylistId", "church", "remotePin", "language"] as const;

const DB_NAME = "worshipfree-data";
const META = "meta";
/** Version of the stored data (the app's own migrations, see migrateSaved in appStore.ts). */
const DATA_VERSION_KEY = "dataVersion";

let dbPromise: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const table of TABLES) if (!db.objectStoreNames.contains(table)) db.createObjectStore(table, { keyPath: "id" });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(t("db.blocked")));
  });
  return dbPromise;
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error(t("db.stopped")));
  });

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** Rows in their saved order; rows missing from the order list go at the end. */
export function inOrder<T extends { id: string }>(rows: T[], order: unknown): T[] {
  if (!Array.isArray(order)) return rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: T[] = [];
  for (const id of order) {
    const row = byId.get(id as string);
    if (row) {
      out.push(row);
      byId.delete(row.id);
    }
  }
  return [...out, ...byId.values()];
}

/** The saved library, or undefined if nothing has been saved yet. */
export async function loadData(): Promise<{ data: Partial<StoredData>; version: number } | undefined> {
  const db = await openDb();
  const tx = db.transaction([...TABLES, META], "readonly");
  const meta = tx.objectStore(META);
  const version = await result(meta.get(DATA_VERSION_KEY));
  if (typeof version !== "number") return undefined;

  const data: Record<string, unknown> = {};
  for (const table of TABLES) {
    const [rows, order] = await Promise.all([result(tx.objectStore(table).getAll()), result(meta.get(`order:${table}`))]);
    data[table] = inOrder(rows as { id: string }[], order);
  }
  for (const key of VALUES) {
    const value = await result(meta.get(key));
    if (value !== undefined) data[key] = value;
  }
  return { data: data as Partial<StoredData>, version };
}

// ---------------------------------------------------------------------------
// Writing only what changed
// ---------------------------------------------------------------------------

export interface Changes {
  /** Nothing is known about what is saved: empty the tables, then write everything. */
  replaceAll: boolean;
  put: Partial<Record<Table, { id: string }[]>>;
  remove: Partial<Record<Table, string[]>>;
  order: Partial<Record<Table, string[]>>;
  values: Partial<Record<(typeof VALUES)[number], unknown>>;
}

/**
 * What to write to go from `before` to `after`. The app never edits saved objects in place (it
 * makes new ones), so an unchanged song is the very same object and needs no writing.
 */
export function changesBetween(before: Partial<StoredData> | undefined, after: StoredData): Changes {
  const changes: Changes = { replaceAll: !before, put: {}, remove: {}, order: {}, values: {} };
  for (const table of TABLES) {
    const next = after[table] as { id: string }[];
    const prev = (before?.[table] ?? []) as { id: string }[];
    if (before && next === prev) continue;
    const old = new Map(prev.map((r) => [r.id, r]));
    const put = next.filter((r) => old.get(r.id) !== r);
    const ids = new Set(next.map((r) => r.id));
    const remove = prev.filter((r) => !ids.has(r.id)).map((r) => r.id);
    if (put.length) changes.put[table] = put;
    if (remove.length) changes.remove[table] = remove;
    const order = next.map((r) => r.id);
    if (!before || order.length !== prev.length || order.some((id, i) => id !== prev[i].id)) changes.order[table] = order;
  }
  for (const key of VALUES) if (!before || before[key] !== after[key]) changes.values[key] = after[key];
  return changes;
}

export const isEmpty = (c: Changes) =>
  !c.replaceAll && [c.put, c.remove, c.order, c.values].every((part) => Object.keys(part).length === 0);

/** Write the changes in one transaction: all of them are saved, or none. */
export async function writeChanges(changes: Changes, dataVersion: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([...TABLES, META], "readwrite");
  const meta = tx.objectStore(META);
  for (const table of TABLES) {
    const store = tx.objectStore(table);
    if (changes.replaceAll) store.clear();
    for (const id of changes.remove[table] ?? []) store.delete(id);
    for (const row of changes.put[table] ?? []) store.put(row);
    if (changes.order[table]) meta.put(changes.order[table], `order:${table}`);
  }
  for (const [key, value] of Object.entries(changes.values)) {
    if (value === undefined) meta.delete(key);
    else meta.put(value, key);
  }
  meta.put(dataVersion, DATA_VERSION_KEY);
  await done(tx);
}

/**
 * Saves the library whenever it changes. Writes go one at a time; if more changes come in while
 * one is being written, the next write covers all of them.
 */
export function createSaver(dataVersion: number, events: { onError: (error: unknown) => void; onSaved?: () => void }) {
  let saved: StoredData | undefined;
  let latest: StoredData | undefined;
  let running: Promise<void> | undefined;

  const run = async () => {
    try {
      // Changes that arrive during a write are picked up by the next turn of the loop.
      while (latest && latest !== saved) {
        const target = latest;
        const changes = changesBetween(saved, target);
        if (!isEmpty(changes)) await writeChanges(changes, dataVersion);
        saved = target;
      }
      events.onSaved?.();
    } catch (e) {
      // Write the whole library next time, rather than guess what got saved.
      saved = undefined;
      events.onError(e);
    } finally {
      running = undefined;
    }
  };

  return {
    /** What is already in the database (after loading), so the first save only writes changes. */
    setSaved(data: StoredData) {
      saved = data;
    },
    save(data: StoredData): Promise<void> {
      latest = data;
      running ??= run();
      return running;
    },
  };
}

// ---------------------------------------------------------------------------
// Other values
// ---------------------------------------------------------------------------

/** Read a value kept beside the library (e.g. the copy taken before an import). */
export async function getValue<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return (await result(db.transaction(META).objectStore(META).get(`extra:${key}`))) as T | undefined;
}

export async function setValue(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(META, "readwrite");
  if (value === undefined) tx.objectStore(META).delete(`extra:${key}`);
  else tx.objectStore(META).put(value, `extra:${key}`);
  await done(tx);
}

/** Ask the browser never to clear the library to free space (desktop app: always kept). */
export function keepDataSafe(): void {
  void navigator.storage?.persist?.().catch(() => undefined);
}
