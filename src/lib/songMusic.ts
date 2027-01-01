// Editing songs that have music. The music is timed to the words, so the two are kept together.

import type { Song } from "./types";

/** The tag songs from a music package carry. */
const MUSIC_TAG = "music";

/** A plain, editable copy: new id, no music, no "music" tag, and any of `suffixes` taken off the end of the title. */
export function withoutMusic(song: Song, id: string, suffixes: string[]): Song {
  const { music: _music, addedAt: _added, ...plain } = structuredClone(song);
  const suffix = suffixes.find((s) => song.title.endsWith(s));
  const title = suffix ? song.title.slice(0, -suffix.length).trim() : song.title;
  return { ...plain, id, title: title || song.title, tags: song.tags.filter((tag) => tag !== MUSIC_TAG) };
}

/** The song to save from the editor. With music, the original sections, order and music are kept. */
export function savedSong(draft: Song, original: Song | undefined): Song {
  if (!original?.music) return draft;
  return { ...draft, sections: original.sections, arrangement: original.arrangement, music: original.music };
}
