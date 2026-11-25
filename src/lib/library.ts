import type { Song } from "./types";

export interface SongFilter {
  query: string;
  /** Only songs with this tag ("" = any). */
  tag: string;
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
  const f: SongFilter = { query: "", tag: "", ...(typeof filter === "string" ? { query: filter } : filter) };
  const q = normalize(f.query);

  const ranked: { song: Song; rank: number }[] = [];
  for (const song of songs) {
    if (f.tag && !song.tags.includes(f.tag)) continue;

    if (!q || normalize(song.title).includes(q)) ranked.push({ song, rank: 0 });
    else if (normalize(firstLine(song)).includes(q) || song.ccliNumber === f.query.trim())
      ranked.push({ song, rank: 1 });
    else {
      const rest = [song.author, song.copyright, ...song.tags, ...song.sections.map((s) => s.lyrics)];
      if (rest.some((t) => t && normalize(t).includes(q))) ranked.push({ song, rank: 2 });
    }
  }

  return ranked
    .sort((a, b) => a.rank - b.rank || a.song.title.localeCompare(b.song.title))
    .map((r) => r.song);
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
