// The `.wfpack` file (PRODUCT_PLAN.md §7): a ZIP holding songs, playlists, themes, the slides
// library, templates, song lists and history, the church profile, and the pictures, videos and
// music they use. One file to back up a whole computer, or to share part of it with another church.
//
//   manifest.json   what this is, when it was made, how many of each
//   songs.json, playlists.json, themes.json, library.json, church.json
//   media.json      the files in media/ (id, name, type)
//   media/<id>.<ext>  named by a hash of their content, so the same picture is never stored twice
//
// Reading a pack never trusts it: only the names above are read, sizes are capped, every list
// is checked and anything malformed is left out.

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { t } from "../i18n/core";
import { guessMediaType } from "./mediaType";
import type { ChurchProfile, LibrarySlide, MusicPiece, Playlist, ServiceTemplate, Song, SongList, SongMusic, SongUse, Theme } from "./types";

export const PACK_FORMAT = "worshipfree-pack";
/**
 * Newest format this app reads. Version 2 added music, and is only written for packs that hold
 * some: an older app then says the pack is too new instead of quietly losing the music.
 */
export const PACK_VERSION = 2;
export const PACK_EXTENSION = "wfpack" as const;
/** Largest pack we will open (all files together, unpacked). */
export const MAX_PACK_BYTES = 1024 * 1024 * 1024;
const MAX_FILES = 20_000;

export interface PackData {
  songs: Song[];
  playlists: Playlist[];
  themes: Theme[];
  slideLibrary: LibrarySlide[];
  templates: ServiceTemplate[];
  songLists: SongList[];
  songUsage: SongUse[];
  church?: Partial<ChurchProfile>;
}

export interface PackMedia {
  id: string;
  name: string;
  type: string;
  data: Uint8Array;
}

export interface PackManifest {
  format: typeof PACK_FORMAT;
  formatVersion: number;
  title: string;
  createdAt: string;
  /** A whole-library backup, rather than a few things picked to share. */
  everything: boolean;
  /** A song package: songs only. Songs already here (same title or CCLI number) are skipped. */
  songPackage?: boolean;
  counts: { songs: number; playlists: number; themes: number; slides: number; templates: number; media: number };
}

export interface Pack {
  manifest: PackManifest;
  data: PackData;
  media: PackMedia[];
}

export class PackError extends Error {}

export const EMPTY_PACK_DATA: PackData = { songs: [], playlists: [], themes: [], slideLibrary: [], templates: [], songLists: [], songUsage: [] };

// ---------------------------------------------------------------------------
// Media references
// ---------------------------------------------------------------------------

// mediaId, imageId (announcements, spotlight, older text slides), logoMediaId, qrImageId…
const MEDIA_KEY = /(^m|M)ediaId$|(^i|I)mageId$/;

/** Every media id used anywhere in `value` (logo, backgrounds, image slides, QR pictures…). */
export function mediaIdsIn(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) mediaIdsIn(v, out);
  else if (value && typeof value === "object")
    for (const [key, v] of Object.entries(value)) {
      if (typeof v === "string") {
        if (v && MEDIA_KEY.test(key)) out.add(v);
      } else mediaIdsIn(v, out);
    }
  return out;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
};

function mediaFile(m: Pick<PackMedia, "id" | "type">): string {
  const ext = EXTENSIONS[m.type];
  return ext ? `media/${m.id}.${ext}` : `media/${m.id}`;
}

export function countsOf(data: PackData, media: number): PackManifest["counts"] {
  return {
    songs: data.songs.length,
    playlists: data.playlists.length,
    themes: data.themes.length,
    slides: data.slideLibrary.length,
    templates: data.templates.length,
    media,
  };
}

/** Build the .wfpack file. Works out the format version itself. */
export function writePack(pack: Pack): Uint8Array {
  const json = (value: unknown) => strToU8(JSON.stringify(value));
  const { data } = pack;
  const formatVersion = pack.media.some((m) => m.type.startsWith("audio/")) ? 2 : 1;
  const files: Zippable = {
    "manifest.json": json({ ...pack.manifest, formatVersion }),
    "songs.json": json(data.songs),
    "playlists.json": json(data.playlists),
    "themes.json": json(data.themes),
    "library.json": json({ slideLibrary: data.slideLibrary, templates: data.templates, songLists: data.songLists, songUsage: data.songUsage }),
    "media.json": json(pack.media.map((m) => ({ id: m.id, name: m.name, type: m.type, file: mediaFile(m) }))),
  };
  if (data.church) files["church.json"] = json(data.church);
  // Pictures, videos and music are already compressed: store them as they are.
  for (const m of pack.media) files[mediaFile(m)] = [m.data, { level: 0 }];
  return zipSync(files, { level: 6 });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const JSON_FILES = new Set(["manifest.json", "songs.json", "playlists.json", "themes.json", "library.json", "church.json", "media.json"]);
const MEDIA_PATH = /^media\/[0-9a-f]{8,64}(\.[a-z0-9]{1,8})?$/;
const MEDIA_ID = /^[0-9a-f]{8,64}$/;
export const MEDIA_TYPE = /^(image|video|audio|font)\/[a-z0-9.+-]+$/;

/** Open a .wfpack file. Throws PackError with a message for people if it can't be used. */
export function readPack(bytes: Uint8Array): Pack {
  if (bytes.length > MAX_PACK_BYTES) throw new PackError(t("pack.tooBigLimit"));
  let files: Record<string, Uint8Array>;
  try {
    let total = 0;
    let count = 0;
    files = unzipSync(bytes, {
      filter: (file) => {
        count += 1;
        total += file.originalSize;
        if (count > MAX_FILES || total > MAX_PACK_BYTES) throw new PackError(t("pack.tooBig"));
        return JSON_FILES.has(file.name) || MEDIA_PATH.test(file.name);
      },
    });
  } catch (e) {
    if (e instanceof PackError) throw e;
    throw new PackError(t("pack.notPackOrDamaged"));
  }

  const read = (name: string): unknown => {
    const file = files[name];
    if (!file) return undefined;
    try {
      return JSON.parse(strFromU8(file));
    } catch {
      throw new PackError(t("pack.partDamaged", { name }));
    }
  };

  const manifest = read("manifest.json") as Partial<PackManifest> | undefined;
  if (!manifest || manifest.format !== PACK_FORMAT) throw new PackError(t("pack.notPack"));
  if (typeof manifest.formatVersion !== "number" || manifest.formatVersion > PACK_VERSION)
    throw new PackError(t("pack.newer"));

  const library = (read("library.json") ?? {}) as Record<string, unknown>;
  const data: PackData = {
    songs: listOf(read("songs.json"), cleanSong),
    playlists: listOf(read("playlists.json"), cleanPlaylist),
    themes: listOf(read("themes.json"), cleanTheme),
    slideLibrary: listOf(library.slideLibrary, cleanLibrarySlide),
    templates: listOf(library.templates, cleanTemplate),
    songLists: listOf(library.songLists, cleanSongList),
    songUsage: listOf(library.songUsage, cleanSongUse),
    church: cleanChurch(read("church.json")),
  };

  const media: PackMedia[] = [];
  for (const entry of asArray(read("media.json"))) {
    if (!isObject(entry)) continue;
    const { id, name, type, file } = entry;
    if (!isString(id) || !MEDIA_ID.test(id) || !isString(file) || !MEDIA_PATH.test(file)) continue;
    const bytes = files[file];
    if (!bytes) continue;
    const label = isString(name) ? name.slice(0, 200) : id;
    // Older backups could hold a picture saved without a type: work it out from the file itself.
    const known = isString(type) && MEDIA_TYPE.test(type) ? type : guessMediaType(bytes.subarray(0, 512), label);
    if (known) media.push({ id, name: label, type: known, data: bytes });
  }

  const title = isString(manifest.title) ? manifest.title.slice(0, 200) : t("pack.defaultTitle");
  const createdAt = isString(manifest.createdAt) ? manifest.createdAt : "";
  // Shown as "pictures and videos", so a song's music files are left out.
  const pictures = media.filter((m) => !m.type.startsWith("audio/")).length;
  return {
    manifest: { format: PACK_FORMAT, formatVersion: manifest.formatVersion, title, createdAt, everything: !!manifest.everything, songPackage: !!manifest.songPackage, counts: countsOf(data, pictures) },
    data,
    media,
  };
}

// ---------------------------------------------------------------------------
// Checking what comes in
// ---------------------------------------------------------------------------

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown): string[] => asArray(v).filter(isString);

function listOf<T>(value: unknown, clean: (v: Obj) => T | undefined): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const v of asArray(value)) {
    if (!isObject(v)) continue;
    const item = clean(v);
    if (item === undefined) continue;
    // The same id twice in one pack: keep the first.
    const id = (item as { id?: unknown }).id;
    if (isString(id)) {
      if (seen.has(id)) continue;
      seen.add(id);
    }
    out.push(item);
  }
  return out;
}

const SECTION_TYPES = new Set(["verse", "chorus", "pre-chorus", "bridge", "intro", "interlude", "outro", "tag", "refrain", "other"]);
const LICENCES = new Set(["public-domain", "user-owned", "licensed"]);

/** Longest piece of music (seconds) we believe: a verse takes well under a minute. */
const MAX_PIECE_SECONDS = 600;
const MAX_PIECE_WORDS = 500;
const MAX_COUNT_BEATS = 8;

type SungWord = NonNullable<MusicPiece["words"]>[number];

const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function isSungWord(v: unknown): v is Obj & SungWord {
  return isObject(v) && isPlace(v.page) && isPlace(v.word) && Number.isFinite(v.at) && Number.isFinite(v.end) && (v.at as number) <= (v.end as number);
}

const isCount = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length <= MAX_COUNT_BEATS && v.every((beat, i) => Number.isFinite(beat) && beat <= 0 && (i === 0 || beat > v[i - 1]));

/** A piece of music as it should be, or undefined if anything in it can't be trusted. */
function cleanPiece(v: unknown): MusicPiece | undefined {
  if (!isObject(v) || !isString(v.mediaId) || !MEDIA_ID.test(v.mediaId)) return undefined;
  if (!Number.isFinite(v.length) || (v.length as number) <= 0 || (v.length as number) > MAX_PIECE_SECONDS || !Array.isArray(v.cues)) return undefined;
  const cues: MusicPiece["cues"] = [];
  for (const cue of v.cues) {
    if (!isObject(cue) || !Number.isInteger(cue.page) || (cue.page as number) < 0 || !Number.isFinite(cue.at)) return undefined;
    cues.push({ page: cue.page as number, at: cue.at as number });
  }
  const piece: MusicPiece = { mediaId: v.mediaId, length: v.length as number, cues };
  if (v.words !== undefined) {
    if (!Array.isArray(v.words) || v.words.length > MAX_PIECE_WORDS || !v.words.every(isSungWord)) return undefined;
    piece.words = v.words.map(({ page, word, at, end }) => ({ page, word, at, end }));
  }
  if (v.count !== undefined) {
    if (!isCount(v.count)) return undefined;
    piece.count = v.count;
  }
  return piece;
}

/** A song's music, or undefined if any of it is malformed: the words then work without it. */
export function cleanMusic(v: unknown): SongMusic | undefined {
  if (!isObject(v) || v.version !== 1 || !isObject(v.sections)) return undefined;
  const intro = cleanPiece(v.intro);
  if (!intro) return undefined;
  const sections: [string, SongMusic["sections"][string]][] = [];
  for (const [id, parts] of Object.entries(v.sections)) {
    if (!isObject(parts)) return undefined;
    const [body, close, final] = [parts.body, parts.close, parts.final].map(cleanPiece);
    if (!body || !close || !final) return undefined;
    sections.push([id, { body, close, final }]);
  }
  return { version: 1, intro, sections: Object.fromEntries(sections), credits: isString(v.credits) ? v.credits : "" };
}

function cleanSong(v: Obj): Song | undefined {
  if (!isString(v.id) || !v.id || !isString(v.title)) return undefined;
  const sections = asArray(v.sections)
    .filter(isObject)
    .filter((s) => isString(s.id) && isString(s.lyrics))
    .map((s) => ({
      id: s.id as string,
      type: (SECTION_TYPES.has(s.type as string) ? s.type : "other") as Song["sections"][number]["type"],
      ...(isString(s.label) ? { label: s.label } : {}),
      lyrics: s.lyrics as string,
    }));
  const { music: rawMusic, ...rest } = v;
  const music = cleanMusic(rawMusic);
  return {
    ...(rest as unknown as Song),
    ...(music ? { music } : {}),
    title: v.title,
    sections,
    arrangement: strings(v.arrangement),
    tags: strings(v.tags),
    language: isString(v.language) ? v.language : "en",
    addedAt: isString(v.addedAt) ? v.addedAt : undefined,
    licenseStatus: (LICENCES.has(v.licenseStatus as string) ? v.licenseStatus : "licensed") as Song["licenseStatus"],
  };
}

/** Item kinds this version can show. Unknown ones (from a newer app) are left out. */
const ITEM_KINDS = new Set([
  "song",
  "text",
  "scripture",
  "image",
  "video",
  "countdown",
  "announcements",
  "servicestart",
  "spotlight",
  "offering",
  "contact",
  "communion",
  "baptism",
  "blank",
  "section",
  "placeholder",
]);

const isItem = (v: unknown): v is Obj => isObject(v) && ITEM_KINDS.has(v.kind as string) && (v.kind !== "song" || isString(v.songId));

function cleanPlaylist(v: Obj): Playlist | undefined {
  if (!isString(v.id) || !isString(v.name)) return undefined;
  const items = asArray(v.items).filter((i) => isItem(i) && isString(i.id)) as unknown as Playlist["items"];
  return { ...(v as unknown as Playlist), items };
}

function cleanTemplate(v: Obj): ServiceTemplate | undefined {
  if (!isString(v.id) || !isString(v.name)) return undefined;
  return { id: v.id, name: v.name, items: asArray(v.items).filter(isItem) as unknown as ServiceTemplate["items"] };
}

function cleanLibrarySlide(v: Obj): LibrarySlide | undefined {
  if (!isString(v.id) || !isString(v.name) || !isItem(v.item)) return undefined;
  return { id: v.id, name: v.name, item: v.item as unknown as LibrarySlide["item"], updatedAt: isString(v.updatedAt) ? v.updatedAt : "" };
}

function cleanTheme(v: Obj): Theme | undefined {
  if (!isString(v.id) || !isString(v.name) || !isObject(v.background) || !isObject(v.text)) return undefined;
  if (!["solid", "gradient", "image", "video"].includes(v.background.type as string)) return undefined;
  const { builtIn: _builtIn, ...theme } = v as unknown as Theme;
  const { highlight, ...text } = theme.text;
  return { ...theme, text: isString(highlight) && /^#[0-9a-f]{6}$/i.test(highlight) ? { ...text, highlight } : text };
}

function cleanSongList(v: Obj): SongList | undefined {
  if (!isString(v.id) || !isString(v.name)) return undefined;
  return { id: v.id, name: v.name, songIds: strings(v.songIds) };
}

function cleanSongUse(v: Obj): SongUse | undefined {
  if (!isString(v.songId) || !isString(v.date) || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return undefined;
  return { songId: v.songId, date: v.date, ...(isString(v.playlist) ? { playlist: v.playlist } : {}) };
}

function cleanChurch(v: unknown): Partial<ChurchProfile> | undefined {
  if (!isObject(v)) return undefined;
  const out: Partial<ChurchProfile> = {};
  if (isString(v.name)) out.name = v.name;
  if (isString(v.logoMediaId)) out.logoMediaId = v.logoMediaId;
  if (isString(v.logoName)) out.logoName = v.logoName;
  if (["top-left", "top-right", "bottom-left", "bottom-right"].includes(v.logoPosition as string))
    out.logoPosition = v.logoPosition as ChurchProfile["logoPosition"];
  if (typeof v.logoSize === "number" && v.logoSize >= 4 && v.logoSize <= 30) out.logoSize = v.logoSize;
  if (typeof v.logoOpacity === "number" && v.logoOpacity >= 0.1 && v.logoOpacity <= 1) out.logoOpacity = v.logoOpacity;
  if (isString(v.ccliLicence)) out.ccliLicence = v.ccliLicence;
  if (isString(v.defaultThemeId)) out.defaultThemeId = v.defaultThemeId;
  return out;
}
