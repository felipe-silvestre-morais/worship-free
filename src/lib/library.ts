import type { Song } from "./types";

export interface SongFilter {
  query: string;
  /** Only songs with this tag ("" = any). */
  tag: string;
  /** Only songs that can be played. */
  withMusic: boolean;
}

/** "pt-BR" → "pt". Songs and the app both name languages this way. */
export const languageBase = (code: string | undefined): string => (code || "en").toLowerCase().split(/[-_]/)[0];

/** "auto": the songs in the app's language. "all": every song. Anything else: that exact language code. */
export type LanguageFilter = string;

/**
 * Keep the songs in the language the person asked for ("auto" = the app's language, Portuguese from
 * Brazil and from Portugal counting as one).
 */
export function filterByLanguage(songs: Song[], mode: LanguageFilter, appLanguage: string): { songs: Song[]; hidden: number } {
  if (mode === "all") return { songs, hidden: 0 };
  const keep =
    mode === "auto"
      ? songs.filter((s) => languageBase(s.language) === languageBase(appLanguage))
      : songs.filter((s) => (s.language || "en").toLowerCase() === mode.toLowerCase());
  return { songs: keep, hidden: songs.length - keep.length };
}

/** The languages songs are in, most songs first. */
export function languagesIn(songs: Song[]): { code: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of songs) {
    const code = s.language || "en";
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

/** First non-empty line of the first section, used for "search by first line". */
export function firstLine(song: Song): string {
  return song.sections[0]?.lyrics.split("\n").find((l) => l.trim() !== "") ?? "";
}

/**
 * Search and filter songs. Title matches rank first, then first line / CCLI number,
 * then anywhere else (author, tags, lyrics). Ties are sorted by title.
 */
export function searchSongs(songs: Song[], filter: Partial<SongFilter> | string): Song[] {
  const f: SongFilter = { query: "", tag: "", withMusic: false, ...(typeof filter === "string" ? { query: filter } : filter) };
  const q = normalize(f.query);

  const ranked: { song: Song; rank: number }[] = [];
  for (const song of songs) {
    if (f.tag && !song.tags.includes(f.tag)) continue;
    if (f.withMusic && !song.music) continue;
    if (!q) {
      ranked.push({ song, rank: 0 });
      continue;
    }
    const text = searchText(song);
    if (text.title.includes(q)) ranked.push({ song, rank: 0 });
    else if (text.first.includes(q) || song.ccliNumber === f.query.trim()) ranked.push({ song, rank: 1 });
    else if (text.rest.includes(q)) ranked.push({ song, rank: 2 });
  }

  return ranked.sort((a, b) => a.rank - b.rank || collator.compare(a.song.title, b.song.title)).map((r) => r.song);
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/**
 * A song's words, cleaned up for searching. Songs are never changed in place (an edit makes a new
 * object), so this is worked out once per song rather than on every key press.
 */
const searchCache = new WeakMap<Song, { title: string; first: string; rest: string }>();
function searchText(song: Song) {
  let text = searchCache.get(song);
  if (!text) {
    const rest = [song.author, song.copyright, ...song.tags, ...song.sections.map((s) => s.lyrics)].filter(Boolean).map((t) => normalize(t!));
    // A character no search contains between parts, so a search never matches across two of them.
    text = { title: normalize(song.title), first: normalize(firstLine(song)), rest: rest.join("\u0001") };
    searchCache.set(song, text);
  }
  return text;
}

/** All tags used by these songs, sorted. */
export function allTags(songs: Song[]): string[] {
  return [...new Set(songs.flatMap((s) => s.tags))].sort();
}

/** Lower-case and drop punctuation and accents, so "o god our help" finds "O God, Our Help". */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
