// Bringing a pack into this computer's library without making duplicates.
//
// Song packages (songs only, shared between churches) match a song only by its CCLI song number
// or title (or the same id, if it came from here).
//
// Whatever the file, a match that is exactly the same is skipped without asking. For matches that
// differ, the person makes one decision for all of them: replace theirs with the file's, or keep
// both (see ImportOptions.all).
//
// Backups and shared playlists match songs more closely:
//   1. the same id: the song came from this library before (or went to that one), so it is the
//      same song, perhaps edited since;
//   2. the same CCLI song number;
//   3. the same title, unless both songs name different authors and have different words;
//   4. the same words under another title.
// A match with exactly the same words and details is simply linked: nothing is added and nothing
// is asked. A match that differs is a conflict, and the person chooses for each one: keep mine,
// use the one in the file, or keep both.
//
// A song with music and one without are never the same song, except by id: the plain hymn and the
// hymn with music are both kept.
//
// Matching uses lookup tables (by id, CCLI number, title and words), built once, so a package of
// 10,000 songs into a library of 10,000 takes a moment rather than 100 million comparisons.
//
// Themes, playlists, slides, templates and song lists are matched by id, and also count as already
// here when another one has the same name and content. Pictures, videos and music are named by their
// content, so they never duplicate.

import { mediaIdsIn, type PackData } from "./pack";
import type { ChurchProfile, Song } from "./types";

export type ConflictKind = "song" | "theme" | "playlist" | "slide" | "template" | "list";
export type Choice = "keep" | "replace" | "both";

/** "package": songs only, skipped when the title or CCLI number is already here. "full": everything else. */
export type MatchMode = "full" | "package";

export interface Conflict {
  /** Unique within a plan, e.g. "song:abc". */
  key: string;
  kind: ConflictKind;
  name: string;
  existingName: string;
  /** Why they were matched, for people. */
  reason: string;
  /** The file's copy was edited more recently than this computer's. */
  incomingNewer: boolean;
  suggested: Choice;
}

export type Library = PackData & { church: ChurchProfile };

export interface ImportPlan {
  conflicts: Conflict[];
  /** New things that will simply be added. */
  added: Record<ConflictKind, number>;
  /** Things already here exactly as in the file: skipped. */
  same: Record<ConflictKind, number>;
}

export interface ImportResult {
  library: Library;
  added: number;
  replaced: number;
  kept: number;
}

const KINDS: ConflictKind[] = ["song", "theme", "playlist", "slide", "template", "list"];
const zero = () => Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<ConflictKind, number>;

// ---------------------------------------------------------------------------
// Comparing
// ---------------------------------------------------------------------------

/** Lower case, no accents or punctuation: "Amazing Grace!" and "amazing grace" are the same title. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Songs are never changed in place, so these can be worked out once per song.
const titleCache = new WeakMap<Song, string>();
const wordsCache = new WeakMap<Song, string>();
const titleOf = (song: Song) => cached(titleCache, song, () => normalizeText(song.title));
const wordsOf = (song: Song) => cached(wordsCache, song, () => normalizeText(song.sections.map((s) => s.lyrics).join(" ")).replace(/ /g, ""));
const ccliOf = (song: Song) => song.ccliNumber?.trim() || undefined;

function cached<K extends object, V>(cache: WeakMap<K, V>, key: K, make: () => V): V {
  let value = cache.get(key);
  if (value === undefined) {
    value = make();
    cache.set(key, value);
  }
  return value;
}

/** JSON with sorted keys and without ids or dates, to compare content made on another computer. */
function contentOf(value: unknown): string {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v)
          .filter(([k, x]) => k !== "id" && k !== "updatedAt" && x !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, x]) => [k, strip(x)]),
      );
    return v;
  };
  return JSON.stringify(strip(value));
}

/** What a congregation sees and a licence report needs; not the theme, which differs per computer. */
function songContent(song: Song): string {
  return contentOf({
    title: titleOf(song),
    author: song.author,
    year: song.year,
    copyright: song.copyright,
    ccliNumber: song.ccliNumber,
    sections: song.sections,
    arrangement: song.arrangement,
    tags: [...song.tags].sort(),
    language: song.language,
    licenseStatus: song.licenseStatus,
    music: song.music,
  });
}

interface Match<T> {
  incoming: T;
  existing?: T;
  identical: boolean;
  sameId: boolean;
  reason: string;
}

/** Lookup table: key → the entries with that key, in library order. */
function lookup<T>(items: T[], key: (item: T) => string | undefined): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

function matchSongs(existing: Song[], incoming: Song[], mode: MatchMode): Match<Song>[] {
  const byId = new Map(existing.map((s) => [s.id, s]));
  const byCcli = lookup(existing, ccliOf);
  const byTitle = lookup(existing, titleOf);
  const byWords = mode === "full" ? lookup(existing, (s) => (wordsOf(s).length >= 20 ? wordsOf(s) : undefined)) : new Map<string, Song[]>();
  // In a backup, each song here pairs with at most one from the file.
  const taken = new Set<string>();
  const free = (list: Song[] | undefined, inc: Song, ok: (s: Song) => boolean = () => true) =>
    list?.find((s) => (mode === "package" || !taken.has(s.id)) && !s.music === !inc.music && ok(s));

  const result = new Map<Song, Match<Song>>();
  const done = (inc: Song, ex: Song | undefined, sameId: boolean, reason: string) => {
    if (ex) taken.add(ex.id);
    result.set(inc, { incoming: inc, existing: ex, sameId, reason, identical: !!ex && songContent(ex) === songContent(inc) });
  };

  // Ids first, so a song that came from here earlier always finds itself.
  for (const inc of incoming) {
    const ex = byId.get(inc.id);
    if (ex && !taken.has(ex.id)) done(inc, ex, true, "Same song, from an earlier import or export");
  }
  for (const inc of incoming) {
    if (result.has(inc)) continue;
    const ccli = ccliOf(inc);
    let ex = ccli ? free(byCcli.get(ccli), inc) : undefined;
    let reason = "Same CCLI song number";
    if (!ex) {
      reason = "Same title";
      if (mode === "package") ex = free(byTitle.get(titleOf(inc)), inc);
      else {
        const author = normalizeText(inc.author ?? "");
        // Two different songs can share a title: only match when nothing says they differ.
        ex = free(byTitle.get(titleOf(inc)), inc, (e) => {
          const otherAuthor = normalizeText(e.author ?? "");
          return wordsOf(e) === wordsOf(inc) || !author || !otherAuthor || author === otherAuthor;
        });
      }
    }
    if (!ex && mode === "full" && wordsOf(inc).length >= 20) {
      ex = free(byWords.get(wordsOf(inc)), inc);
      reason = "Same words";
    }
    done(inc, ex, false, reason);
  }
  return incoming.map((inc) => result.get(inc)!);
}

/** Matched by id; or, with another id, by the same name and content (made separately, or already imported). */
function matchById<T extends { id: string; name: string }>(existing: T[], incoming: T[]): Match<T>[] {
  const byId = new Map(existing.map((x) => [x.id, x]));
  const byName = lookup(existing, (x) => x.name);
  return incoming.map((inc) => {
    const ex = byId.get(inc.id);
    if (ex) return { incoming: inc, existing: ex, sameId: true, identical: contentOf(ex) === contentOf(inc), reason: "Same one, from an earlier import or export" };
    const content = contentOf(inc);
    const twin = byName.get(inc.name)?.find((e) => contentOf(e) === content);
    return { incoming: inc, existing: twin, sameId: false, identical: !!twin, reason: "" };
  });
}

// ---------------------------------------------------------------------------
// Ids that point at songs and themes
// ---------------------------------------------------------------------------

/** Copy of `value` with song and theme ids swapped as in the maps. */
function remap<T>(value: T, songs: Map<string, string>, themes: Map<string, string>): T {
  if (songs.size === 0 && themes.size === 0) return value;
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === "string") {
      if (key === "songId") return songs.get(v) ?? v;
      if (key === "themeId" || key === "defaultThemeId") return themes.get(v) ?? v;
      return v;
    }
    if (Array.isArray(v)) return key === "songIds" ? v.map((x) => (typeof x === "string" ? (songs.get(x) ?? x) : x)) : v.map((x) => walk(x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return walk(value) as T;
}

// ---------------------------------------------------------------------------
// Planning and applying
// ---------------------------------------------------------------------------

type Rest = Pick<PackData, "playlists" | "slideLibrary" | "templates" | "songLists">;

interface Analysis {
  themes: Match<PackData["themes"][number]>[];
  songs: Match<Song>[];
  playlists: Match<PackData["playlists"][number]>[];
  slides: Match<PackData["slideLibrary"][number]>[];
  templates: Match<PackData["templates"][number]>[];
  lists: Match<PackData["songLists"][number]>[];
}

function linkMap<T extends { id: string }>(matches: Match<T>[]): Map<string, string> {
  return new Map(matches.filter((m) => m.existing).map((m) => [m.incoming.id, m.existing!.id]));
}

const restOf = (data: PackData): Rest => ({ playlists: data.playlists, slideLibrary: data.slideLibrary, templates: data.templates, songLists: data.songLists });

function analyse(current: Library, incoming: PackData, mode: MatchMode): Analysis {
  const themes = matchById(current.themes, incoming.themes);
  const songs = matchSongs(current.songs, incoming.songs, mode);
  // The rest of the file, with matched songs and themes pointing at this computer's ones.
  const rest = remap(restOf(incoming), linkMap(songs), linkMap(themes));
  const lists = matchById(current.songLists, rest.songLists);
  return {
    themes,
    songs,
    playlists: matchById(current.playlists, rest.playlists),
    slides: matchById(current.slideLibrary, rest.slideLibrary),
    templates: matchById(current.templates, rest.templates),
    // A package's song list that is already here just gains the package's new songs (see applyImport).
    lists: mode === "package" ? lists.map((m) => ({ ...m, identical: !!m.existing })) : lists,
  };
}

const nameOf = (x: { name?: string; title?: string }) => x.name ?? x.title ?? "";

function eachGroup(a: Analysis): [ConflictKind, Match<{ id: string; name?: string; title?: string; updatedAt?: string }>[]][] {
  return [
    ["song", a.songs],
    ["theme", a.themes],
    ["playlist", a.playlists],
    ["slide", a.slides],
    ["template", a.templates],
    ["list", a.lists],
  ];
}

function planFrom(a: Analysis): ImportPlan {
  const plan: ImportPlan = { conflicts: [], added: zero(), same: zero() };
  for (const [kind, matches] of eachGroup(a)) {
    for (const m of matches) {
      if (!m.existing) plan.added[kind] += 1;
      else if (m.identical) plan.same[kind] += 1;
      else {
        const newer = !!m.incoming.updatedAt && !!m.existing.updatedAt && m.incoming.updatedAt > m.existing.updatedAt;
        plan.conflicts.push({
          key: `${kind}:${m.incoming.id}`,
          kind,
          name: nameOf(m.incoming),
          existingName: nameOf(m.existing),
          reason: m.reason,
          incomingNewer: newer,
          // The same song edited on another computer: take the newer copy. Otherwise keep mine.
          suggested: m.sameId && newer ? "replace" : "keep",
        });
      }
    }
  }
  return plan;
}

/** What importing `incoming` would do, and what needs a decision. */
export function planImport(current: Library, incoming: PackData, mode: MatchMode = "full"): ImportPlan {
  return planFrom(analyse(current, incoming, mode));
}

export interface ImportOptions {
  /** One decision for everything that is here already but different. Overrides `choices`. */
  all?: Choice;
  /** Decision per conflict key; missing ones use `all`, then the suggestion. */
  choices: Record<string, Choice>;
  /** Also take the church name, logo and settings from the file. */
  useChurch: boolean;
  mode?: MatchMode;
}

/** The library after importing `incoming`. */
export function applyImport(current: Library, incoming: PackData, options: ImportOptions): ImportResult {
  const a = analyse(current, incoming, options.mode ?? "full");
  const suggested = new Map(planFrom(a).conflicts.map((c) => [c.key, c.suggested]));
  const choiceFor = (kind: ConflictKind, id: string): Choice =>
    options.all ?? options.choices[`${kind}:${id}`] ?? suggested.get(`${kind}:${id}`) ?? "keep";
  const counts = { added: 0, replaced: 0, kept: 0 };
  const newId = () => crypto.randomUUID();

  /**
   * Merge one kind. Returns the new list and where each incoming id now lives on this computer.
   * `prepare` fixes up an incoming item (e.g. song and theme ids) before it is stored.
   */
  function merge<T extends { id: string }>(kind: ConflictKind, list: T[], matches: Match<T>[], prepare: (x: T, existing?: T) => T = (x) => x) {
    const ids = new Map<string, string>();
    const taken = new Set(list.map((x) => x.id));
    const replaced = new Map<string, T>();
    const added: T[] = [];
    for (const m of matches) {
      const inc = m.incoming;
      if (m.existing && m.identical) {
        ids.set(inc.id, m.existing.id);
        continue;
      }
      if (m.existing) {
        const choice = choiceFor(kind, inc.id);
        if (choice === "keep") {
          ids.set(inc.id, m.existing.id);
          counts.kept += 1;
          continue;
        }
        if (choice === "replace") {
          const id = m.existing.id;
          replaced.set(id, { ...prepare(inc, m.existing), id });
          ids.set(inc.id, id);
          counts.replaced += 1;
          continue;
        }
      }
      // New, or "keep both".
      const id = taken.has(inc.id) ? newId() : inc.id;
      taken.add(id);
      ids.set(inc.id, id);
      added.push({ ...prepare(inc), id });
      counts.added += 1;
    }
    const out = replaced.size > 0 ? list.map((x) => replaced.get(x.id) ?? x) : list;
    return { list: added.length > 0 ? [...out, ...added] : out, ids };
  }

  // Themes first: songs and playlists point at them.
  const themes = merge("theme", current.themes, a.themes);
  const noMap = new Map<string, string>();
  // A song's "added" date is when it reached this computer, not when it was made on another one.
  const now = new Date().toISOString();
  const songs = merge("song", current.songs, a.songs, (s, existing) => ({ ...remap(s, noMap, themes.ids), addedAt: existing ? existing.addedAt : now }));

  // Everything else from the file again, now pointing at the songs and themes as merged.
  const rest = remap(restOf(incoming), songs.ids, themes.ids);
  // Keep the matches found when planning (so what was shown is what happens), with the final ids.
  const withRest = <T extends { id: string }>(matches: Match<T>[], list: T[]) => matches.map((m, i) => ({ ...m, incoming: list[i] }));

  // A fresh computer's empty "Sunday service" is replaced by the file's one of the same name.
  const incomingNames = new Set(rest.playlists.map((p) => p.name));
  const currentPlaylists = current.playlists.filter((p) => !(p.items.length === 0 && incomingNames.has(p.name)));

  // Library slides before playlists and templates: their slides point at them (libraryId), and a
  // library slide may get a new id here ("keep both", or an id already taken).
  const slides = merge("slide", current.slideLibrary, withRest(a.slides, rest.slideLibrary));
  const relink = <T extends { items: { libraryId?: string }[] }>(x: T): T =>
    x.items.some((i) => i.libraryId && slides.ids.has(i.libraryId))
      ? { ...x, items: x.items.map((i) => (i.libraryId && slides.ids.has(i.libraryId) ? { ...i, libraryId: slides.ids.get(i.libraryId) } : i)) }
      : x;
  const playlists = merge("playlist", currentPlaylists, withRest(a.playlists, rest.playlists), relink);
  const templates = merge("template", current.templates, withRest(a.templates, rest.templates), relink);
  const lists = merge("list", current.songLists, withRest(a.lists, rest.songLists));
  if (options.mode === "package") {
    // Lists already here gain the package's songs they don't have yet.
    const extra = new Map(rest.songLists.map((l) => [lists.ids.get(l.id)!, l.songIds]));
    lists.list = lists.list.map((l) => {
      const add = extra.get(l.id)?.filter((id) => !l.songIds.includes(id));
      return add && add.length > 0 ? { ...l, songIds: [...l.songIds, ...new Set(add)] } : l;
    });
  }

  // Song history: everything from both, once per song and day.
  const seen = new Set(current.songUsage.map((u) => `${u.songId}|${u.date}`));
  const songUsage = [...current.songUsage];
  for (const use of remap(incoming.songUsage, songs.ids, themes.ids)) {
    const key = `${use.songId}|${use.date}`;
    if (!seen.has(key)) {
      seen.add(key);
      songUsage.push(use);
    }
  }

  const church = options.useChurch && incoming.church ? { ...current.church, ...remap(incoming.church, noMap, themes.ids) } : current.church;

  return {
    library: {
      songs: songs.list,
      themes: themes.list,
      playlists: playlists.list.length > 0 ? playlists.list : current.playlists,
      slideLibrary: slides.list,
      templates: templates.list,
      songLists: lists.list,
      songUsage,
      church,
    },
    ...counts,
  };
}

// ---------------------------------------------------------------------------
// Choosing what to export
// ---------------------------------------------------------------------------

export interface ExportSelection {
  /** Everything: a backup of this computer. */
  everything: boolean;
  playlistIds: string[];
  /** All songs, not only those in the chosen playlists. */
  allSongs: boolean;
  themes: boolean;
  slideLibrary: boolean;
  templates: boolean;
  church: boolean;
}

/** The part of the library to put in a pack. Built-in themes are never included. */
export function selectForExport(library: Library, sel: ExportSelection): PackData {
  if (sel.everything) return { ...library, themes: library.themes.filter((t) => !t.builtIn) };
  const playlists = library.playlists.filter((p) => sel.playlistIds.includes(p.id));
  const usedSongs = new Set(playlists.flatMap((p) => p.items.flatMap((i) => (i.kind === "song" ? [i.songId] : []))));
  const songs = sel.allSongs ? library.songs : library.songs.filter((s) => usedSongs.has(s.id));
  // Themes the chosen things use come along, so they look the same on the other computer.
  const usedThemes = new Set<string>();
  const collect = (v: unknown) => JSON.stringify(v, (k, x) => (k === "themeId" || k === "defaultThemeId" ? (usedThemes.add(x), x) : x));
  collect([playlists, songs, sel.church ? library.church : null]);
  return {
    songs,
    playlists,
    themes: library.themes.filter((t) => !t.builtIn && (sel.themes || usedThemes.has(t.id))),
    slideLibrary: sel.slideLibrary ? library.slideLibrary : [],
    templates: sel.templates ? library.templates : [],
    songLists: sel.allSongs ? library.songLists : [],
    // When and how often songs were sung stays here: it is only part of a full backup.
    songUsage: [],
    church: sel.church ? library.church : undefined,
  };
}

export type SongPackageSource = { by: "all" } | { by: "list"; listId: string } | { by: "tag"; tag: string };

/**
 * A song package: just songs (and the song list they came from), to share with another church.
 * Themes and history stay here: they belong to this church.
 */
export function selectSongPackage(library: Library, source: SongPackageSource): PackData {
  const list = source.by === "list" ? library.songLists.find((l) => l.id === source.listId) : undefined;
  const ids = list ? new Set(list.songIds) : undefined;
  const songs = library.songs
    .filter((s) => (source.by === "all" ? true : source.by === "tag" ? s.tags.includes(source.tag) : ids!.has(s.id)))
    .map(({ themeId: _theme, ...s }) => s);
  return {
    songs,
    playlists: [],
    themes: [],
    slideLibrary: [],
    templates: [],
    songLists: list ? [list] : [],
    songUsage: [],
  };
}

/** The pictures, videos and music a pack needs. */
export function mediaFor(data: PackData): string[] {
  return [...mediaIdsIn(data)];
}
