// When each piece of a song's music starts, and when each slide comes up.

import { effectiveSequence } from "./songText";
import type { MusicPiece, Song } from "./types";

/** The words of one slide, and the beats counted before them. Times are seconds in the whole track. */
export interface SungSlide {
  words: { word: number; at: number; end: number }[];
  count?: { beats: number[]; until: number };
}

export interface MusicTimeline {
  pieces: { mediaId: string; start: number }[];
  /**
   * Sorted by `at` (seconds). The first verse comes up at 0, to be read during the intro, and again
   * when its singing starts, in case someone moved on during the intro.
   */
  cues: { slideKey: string; at: number }[];
  /** By slide key. Empty for packages without word times. */
  slides: Map<string, SungSlide>;
}

export type TimelineResult = { ok: true; timeline: MusicTimeline } | { ok: false; missing: string[] };

/** The timeline of a song in a playlist item, or the ids of the sections that have no music. */
export function buildTimeline(song: Song, itemId: string, arrangement?: string[]): TimelineResult {
  const known = new Set(song.sections.map((s) => s.id));
  // Slide keys count every place in the order, also those of sections that are gone (see buildSongSlides).
  const order = effectiveSequence(song, arrangement)
    .map((id, position) => ({ id, position }))
    .filter(({ id }) => known.has(id));
  const music = song.music;
  const missing = [...new Set(order.map(({ id }) => id).filter((id) => !music || !Object.hasOwn(music.sections, id)))];
  if (!music || missing.length > 0) return { ok: false, missing };

  const timeline: MusicTimeline = { pieces: [], cues: [], slides: new Map() };
  let start = 0;
  const add = (piece: MusicPiece, position: number) => {
    timeline.pieces.push({ mediaId: piece.mediaId, start });
    for (const cue of piece.cues) timeline.cues.push({ slideKey: `${itemId}:${position}:${cue.page}`, at: Math.max(0, start + cue.at) });
    for (const { page, word, at, end } of piece.words ?? []) {
      const key = `${itemId}:${position}:${page}`;
      let slide = timeline.slides.get(key);
      if (!slide) {
        slide = { words: [] };
        // The count leads to the first word of the piece it comes with.
        if (piece.count && piece.words?.[0].page === page) slide.count = { beats: piece.count.map((beat) => start + beat), until: start + at };
        timeline.slides.set(key, slide);
      }
      slide.words.push({ word, at: start + at, end: start + end });
    }
    start += piece.length;
  };

  add(music.intro, order[0]?.position ?? 0);
  order.forEach(({ id, position }, i) => {
    const { body, close, final } = music.sections[id];
    add(body, position);
    add(i === order.length - 1 ? final : close, position);
  });

  timeline.cues.sort((a, b) => a.at - b.at);
  const first = timeline.cues[0];
  if (first && first.at > 0) timeline.cues.unshift({ ...first, at: 0 });
  return { ok: true, timeline };
}

/** The place in `cues` of the last one reached at a time in the track. */
export function cueAt(timeline: MusicTimeline, seconds: number): number {
  return Math.max(0, timeline.cues.filter((cue) => cue.at <= seconds).length - 1);
}

/** The song's own order cut into verses, each with the sections sung after it. Anything before the first verse is `lead`. */
function verseGroups(song: Song): { lead: string[]; groups: { id: string; sections: string[] }[] } {
  const verses = new Set(song.sections.filter((s) => s.type === "verse").map((s) => s.id));
  const lead: string[] = [];
  const groups: { id: string; sections: string[] }[] = [];
  for (const id of effectiveSequence(song)) {
    if (verses.has(id)) groups.push({ id, sections: [id] });
    else (groups.at(-1)?.sections ?? lead).push(id);
  }
  return { lead, groups };
}

/** One switch per verse. A verse carries the sections after it, up to the next verse. */
export function verseSwitches(song: Song, arrangement?: string[]): { id: string; label: string; on: boolean }[] {
  const sung = new Set(effectiveSequence(song, arrangement));
  const labels = new Map(song.sections.map((s) => [s.id, s.label ?? s.id]));
  const ids = new Set(verseGroups(song).groups.map((g) => g.id));
  return [...ids].map((id) => ({ id, label: labels.get(id) ?? id, on: sung.has(id) }));
}

/** New arrangement, or undefined when every verse is on. The last verse left on cannot be switched off. */
export function toggleVerse(song: Song, arrangement: string[] | undefined, verseId: string): string[] | undefined {
  const on = new Set(verseSwitches(song, arrangement).filter((v) => v.on).map((v) => v.id));
  if (!on.delete(verseId)) on.add(verseId);
  if (on.size === 0) return arrangement;
  const { lead, groups } = verseGroups(song);
  if (groups.every((g) => on.has(g.id))) return undefined;
  return [...lead, ...groups.filter((g) => on.has(g.id)).flatMap((g) => g.sections)];
}
