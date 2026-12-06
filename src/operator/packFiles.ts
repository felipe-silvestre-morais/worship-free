// Saving and opening .wfpack files, and the import itself (with an undo copy taken first).

import { createStore } from "zustand/vanilla";
import { formatList, t } from "../i18n/core";
import { isTauri } from "../lib/bridge";
import { getValue, setValue } from "../lib/db";
import { getMediaBlob, listMedia, putMediaWithId } from "../lib/media";
import { guessMediaType } from "../lib/mediaType";
import {
  countsOf,
  MAX_PACK_BYTES,
  MEDIA_TYPE,
  PACK_EXTENSION,
  PACK_FORMAT,
  PACK_VERSION,
  PackError,
  readPack,
  writePack,
  type Pack,
  type PackData,
  type PackManifest,
  type PackMedia,
} from "../lib/pack";
import {
  applyImport,
  planImport,
  mediaFor,
  selectForExport,
  selectSongPackage,
  type ExportSelection,
  type ImportOptions,
  type Library,
  type SongPackageSource,
} from "../lib/packImport";
import { useAppStore } from "./appStore";
import { exportFileName, saveFile } from "./exportPlaylist";
import { savedToDisk, startedFresh } from "./storage";

/** A pack waiting for the person to look at it and import it (or an error opening one). */
export const packInbox = createStore<{ pack?: Pack; error?: string }>(() => ({}));

export function libraryOf(s = useAppStore.getState()): Library {
  return {
    songs: s.songs,
    playlists: s.playlists,
    themes: s.themes,
    slideLibrary: s.slideLibrary,
    templates: s.templates,
    songLists: s.songLists,
    songUsage: s.songUsage,
    church: s.church,
  };
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/** Build a backup or shared pack and ask where to save it. Returns false if the person cancelled. */
export function exportPack(selection: ExportSelection, title: string): Promise<boolean> {
  return savePack(selectForExport(libraryOf(), selection), title, { everything: selection.everything });
}

/** Save a song package (songs only). Returns false if the person cancelled. */
export function exportSongPackage(source: SongPackageSource, title: string): Promise<boolean> {
  return savePack(selectSongPackage(libraryOf(), source), title, { everything: false, songPackage: true });
}

async function savePack(data: PackData, title: string, kind: Pick<PackManifest, "everything" | "songPackage">): Promise<boolean> {
  const known = new Map((await listMedia()).map((m) => [m.id, m]));
  const media: PackMedia[] = [];
  // Room for the songs, playlists and the rest, which go in the file too.
  let size = new TextEncoder().encode(JSON.stringify(data)).length;
  for (const id of mediaFor(data)) {
    const info = known.get(id);
    const blob = info && (await getMediaBlob(id));
    if (!info || !blob) continue;
    const data = new Uint8Array(await blob.arrayBuffer());
    const type = [info.type, blob.type].find((x) => MEDIA_TYPE.test(x)) || guessMediaType(data.subarray(0, 512), info.name);
    media.push({ id, name: info.name, type, data });
    size += data.length;
    // A file this big couldn't be opened again (on any computer): say so now, not on the day it's needed.
    if (size > MAX_PACK_BYTES) throw new Error(t("pack.tooBigToSave"));
  }
  const bytes = writePack({
    manifest: {
      format: PACK_FORMAT,
      formatVersion: PACK_VERSION,
      title,
      createdAt: new Date().toISOString(),
      ...kind,
      counts: countsOf(data, media.length),
    },
    data,
    media,
  });
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" });
  return saveFile(blob, exportFileName(title, PACK_EXTENSION));
}

/** "WorshipFree backup 2026-11-26" */
export function backupName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return t("backup.fileTitle", { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
}

// ---------------------------------------------------------------------------
// Open
// ---------------------------------------------------------------------------

/** Long work in progress: the app shows a progress bar over everything until it is done. */
export interface Busy {
  title: string;
  step: string;
  /** 0 to 1 */
  progress: number;
}
export const busyStore = createStore<{ busy?: Busy }>(() => ({}));

/** Show a step, and let the screen draw it before the work carries on. */
async function step(title: string, text: string, progress: number) {
  busyStore.setState({ busy: { title, step: text, progress } });
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}
const idle = () => busyStore.setState({ busy: undefined });

async function open(read: () => Promise<Uint8Array> | Uint8Array) {
  try {
    await step(t("busy.opening"), t("busy.reading"), 0.2);
    const bytes = await read();
    await step(t("busy.opening"), t("busy.looking"), 0.6);
    packInbox.setState({ pack: readPack(bytes), error: undefined }, true);
  } catch (e) {
    packInbox.setState({ pack: undefined, error: e instanceof PackError ? e.message : t("pack.couldNotOpen") }, true);
  } finally {
    idle();
  }
}

/**
 * Song packages that come with WorshipFree (in public/packs/, so they are part of every build,
 * desktop and web). Nothing is added to the library until someone chooses to install one.
 */
export const BUNDLED_PACKS = [
  { id: "public-domain-hymns", file: "packs/public-domain-hymns-1036.wfpack", songs: 1036 },
] as const;
export type BundledPack = (typeof BUNDLED_PACKS)[number];

/** Open a package that comes with the app, and show what is in it, like any other pack. */
export async function openBundledPack(pack: BundledPack): Promise<void> {
  await open(() => fetchBundled(pack));
  openedBundled = { id: pack.id, pack: packInbox.getState().pack };
}

async function fetchBundled(pack: BundledPack): Promise<Uint8Array> {
  const response = await fetch(new URL(pack.file, document.baseURI));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The bundled package last opened for import, so installing it can be remembered. */
let openedBundled: { id: string; pack?: Pack } | undefined;

const bundledKey = (id: string) => `bundled:${id}`;

/** Which packages that come with the app are already installed here. */
export const bundledStatus = createStore<{ installed: string[] }>(() => ({ installed: [] }));

export async function loadBundledStatus(): Promise<void> {
  const installed: string[] = [];
  for (const pack of BUNDLED_PACKS) if (await getValue(bundledKey(pack.id)).catch(() => undefined)) installed.push(pack.id);
  bundledStatus.setState({ installed });
}

async function markBundled(id: string): Promise<void> {
  await setValue(bundledKey(id), { at: new Date().toISOString() }).catch(() => undefined);
  bundledStatus.setState((s) => (s.installed.includes(id) ? s : { installed: [...s.installed, id] }));
}

/**
 * The first time WorshipFree runs on a computer, install the packages that come with it, so
 * nobody has to find the button in Settings. Computers that already had a library are left alone:
 * the person may have removed songs on purpose.
 */
export async function installBundledOnFirstRun(): Promise<void> {
  await loadBundledStatus();
  if (!startedFresh()) return;
  for (const bundled of BUNDLED_PACKS) {
    if (bundledStatus.getState().installed.includes(bundled.id)) continue;
    try {
      await step(t("busy.installing", { title: t("bundled.hymnsTitle") }), t("busy.reading"), 0.1);
      const pack = readPack(await fetchBundled(bundled));
      await importPack(pack, { all: "keep", choices: {}, useChurch: false });
      await markBundled(bundled.id);
    } catch (e) {
      // No harm done: the button in Settings still installs it.
      console.warn("bundled install failed", e);
      idle();
    }
  }
}

/** Ask for a .wfpack file and show what is in it. */
export async function choosePackFile(): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const buffer = await invoke<ArrayBuffer>("pick_pack");
    if (buffer.byteLength > 0) await open(() => new Uint8Array(buffer));
    return;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = `.${PACK_EXTENSION}`;
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void open(async () => new Uint8Array(await file.arrayBuffer()));
  };
  input.click();
}

/**
 * In the desktop app, a pack double-clicked in Explorer or Finder opens WorshipFree (or comes to
 * the window already open). Show it for import.
 */
export async function watchOpenedPacks(): Promise<() => void> {
  if (!isTauri()) return () => undefined;
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  const take = async () => {
    const buffer = await invoke<ArrayBuffer>("take_opened_pack").catch(() => new ArrayBuffer(0));
    if (buffer.byteLength > 0) await open(() => new Uint8Array(buffer));
  };
  const stop = await listen("pack-opened", () => void take());
  await take();
  return stop;
}

// ---------------------------------------------------------------------------
// Import and undo
// ---------------------------------------------------------------------------

/** The library as it was before the last import, kept in the database (it can be large). */
const UNDO_KEY = "beforeImport";

export interface UndoCopy {
  at: string;
  title: string;
  library: Library;
}

export async function lastUndo(): Promise<UndoCopy | undefined> {
  return getValue<UndoCopy>(UNDO_KEY).catch(() => undefined);
}

/** Import the pack. Returns a sentence saying what happened. */
export async function importPack(pack: Pack, options: ImportOptions): Promise<string> {
  const title = pack.manifest.songPackage
    ? t("busy.installing", { title: pack.manifest.title })
    : t("busy.importing", { title: pack.manifest.title });
  try {
    // Pictures first, so nothing points at a file that isn't there yet.
    const media = pack.media;
    for (const [i, m] of media.entries()) {
      await step(title, t("busy.copyingMedia", { n: i + 1, total: media.length }), 0.05 + 0.35 * (i / media.length));
      await putMediaWithId({ id: m.id, name: m.name, type: m.type }, new Blob([m.data as Uint8Array<ArrayBuffer>], { type: m.type }));
    }

    await step(title, t("busy.keepingCopy"), 0.45);
    const before = libraryOf();
    let undoSaved = true;
    try {
      await setValue(UNDO_KEY, { at: new Date().toISOString(), title: pack.manifest.title, library: before } satisfies UndoCopy);
    } catch {
      undoSaved = false;
    }

    await step(title, pack.manifest.songPackage ? t("busy.addingSongs") : t("busy.bringingIn"), 0.6);
    const result = applyImport(before, pack.data, { ...options, mode: pack.manifest.songPackage ? "package" : "full" });
    useAppStore.getState().replaceLibrary(result.library);
    undoChanged();

    await step(title, t("busy.saving"), 0.8);
    await savedToDisk();
    await step(title, t("busy.done"), 1);

    if (openedBundled && openedBundled.pack === pack) await markBundled(openedBundled.id);
    const skipped = Object.values(planSkips(before, pack)).reduce((a, b) => a + b, 0);
    return importSummary(result, skipped, undoSaved);
  } finally {
    idle();
  }
}

/**
 * "500 added, 500 replaced and 3 kept as they were. 2 already here exactly the same, so skipped."
 * Each number takes the right plural form for the app's language.
 */
export function importSummary(
  result: { added: number; replaced: number; kept: number },
  skipped: number,
  undoSaved = true,
): string {
  const parts: string[] = [];
  if (result.added > 0) parts.push(t("import.added", { count: result.added }));
  if (result.replaced > 0) parts.push(t("import.replaced", { count: result.replaced }));
  if (result.kept > 0) parts.push(t("import.kept", { count: result.kept }));
  let done = parts.length > 0 ? t("import.sentence", { parts: formatList(parts) }) : t("import.nothingNew");
  done = done.charAt(0).toUpperCase() + done.slice(1);
  if (parts.length > 0 && skipped > 0) done += ` ${t("import.skipped", { count: skipped })}`;
  return undoSaved ? done : `${done} ${t("import.noUndoRoom")}`;
}

/** How many of each kind are already here exactly as in the pack. */
function planSkips(before: Library, pack: Pack) {
  return planImport(before, pack.data, pack.manifest.songPackage ? "package" : "full").same;
}

/** Put the library back as it was before the last import. */
export async function undoImport(): Promise<boolean> {
  const copy = await lastUndo();
  if (!copy) return false;
  useAppStore.getState().replaceLibrary(copy.library);
  await setValue(UNDO_KEY, undefined);
  undoChanged();
  return true;
}

/** Bumped whenever the undo copy is saved or used, so screens showing it refresh. */
export const undoVersion = createStore<{ n: number }>(() => ({ n: 0 }));
const undoChanged = () => undoVersion.setState((s) => ({ n: s.n + 1 }));
