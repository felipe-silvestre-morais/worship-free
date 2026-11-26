// Opening the library when the app starts, and saving it as it changes (see lib/db.ts).

import { createStore } from "zustand/vanilla";
import { setLanguage, t } from "../i18n/core";
import { defaultTemplate } from "../lib/templates";
import { createSaver, keepDataSafe, loadData, type StoredData } from "../lib/db";
import { type AppState, DATA_VERSION, migrateSaved, storedData, useAppStore, withDefaults } from "./appStore";

/** Where versions before the database kept everything (limited to about 5 MB). */
const LEGACY_KEY = "worshipfree.app";
/** The old copy is kept under this name after it has been moved into the database. */
const LEGACY_BACKUP_KEY = "worshipfree.app.before-database";

/** Set when saving fails, so the operator can be told. */
export const saveStatus = createStore<{ error?: string }>(() => ({}));

function readLegacy(): { data: Partial<StoredData>; version: number; raw: string } | undefined {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { state?: Partial<StoredData>; version?: number };
    if (!parsed.state) return undefined;
    return { data: parsed.state, version: parsed.version ?? 0, raw };
  } catch {
    return undefined;
  }
}

/**
 * Load the saved library into the app, moving it out of the old local storage the first time,
 * then keep saving every change. Throws if the database can't be opened.
 */
export async function openLibrary(): Promise<void> {
  keepDataSafe();
  const stored = await loadData();
  const legacy = stored ? undefined : readLegacy();
  const loaded = stored ?? legacy;
  freshStart = !loaded;

  if (loaded) {
    const data = loaded.version < DATA_VERSION ? migrateSaved(loaded.data, loaded.version) : loaded.data;
    useAppStore.setState(withDefaults(data as Partial<AppState>, useAppStore.getState()), true);
  }
  // Show the app in the saved language (the computer's own, the first time).
  setLanguage(useAppStore.getState().language);
  if (!loaded) {
    // A fresh start: name the first playlist and the Sunday template in that language.
    const s = useAppStore.getState();
    useAppStore.setState({
      playlists: s.playlists.map((p) => ({ ...p, name: t("playlist.firstName") })),
      templates: [defaultTemplate()],
    });
  }

  const saver = createSaver(DATA_VERSION, {
    onError: (e) => saveStatus.setState({ error: e instanceof Error ? e.message : String(e) }),
    onSaved: () => {
      if (saveStatus.getState().error) saveStatus.setState({ error: undefined });
    },
  });
  // Already in the database as loaded: only write what differs (new defaults, migrations).
  if (stored && stored.version === DATA_VERSION) saver.setSaved(stored.data as StoredData);
  await saver.save(storedData(useAppStore.getState()));
  if (saveStatus.getState().error) throw new Error(saveStatus.getState().error);

  if (legacy) {
    // Safely in the database now. Keep the old copy under another name, in case it is ever needed.
    try {
      localStorage.removeItem(LEGACY_KEY);
      localStorage.setItem(LEGACY_BACKUP_KEY, legacy.raw);
    } catch {
      // No room for the spare copy; the database has everything.
    }
  }

  // Every change is saved; a later successful save clears an earlier error.
  useAppStore.subscribe((state) => void saver.save(storedData(state)));
  flush = () => saver.save(storedData(useAppStore.getState()));
}

let flush: () => Promise<void> = async () => undefined;

let freshStart = false;
/** True when this run of the app created the library: nothing was saved on this computer before. */
export const startedFresh = () => freshStart;

/** Resolves once everything changed so far is in the database (or failed: see saveStatus). */
export function savedToDisk(): Promise<void> {
  return flush();
}
