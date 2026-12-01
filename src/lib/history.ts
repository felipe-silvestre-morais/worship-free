import { formatDate as formatLocalDate, getLanguage, t } from "../i18n/core";
import type { SongUse } from "./types";

/** Local date as "YYYY-MM-DD". */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Add a use, once per song per day. */
export function addUse(usage: SongUse[], use: SongUse): SongUse[] {
  if (usage.some((u) => u.songId === use.songId && u.date === use.date)) return usage;
  return [...usage, use];
}

export interface SongStats {
  /** Most recent date, "YYYY-MM-DD". */
  last?: string;
  count: number;
  dates: string[];
}

/** Per-song history, newest date first. */
export function songStats(usage: SongUse[]): Map<string, SongStats> {
  const stats = new Map<string, SongStats>();
  for (const u of usage) {
    const s = stats.get(u.songId) ?? { count: 0, dates: [] };
    s.count++;
    s.dates.push(u.date);
    if (!s.last || u.date > s.last) s.last = u.date;
    stats.set(u.songId, s);
  }
  for (const s of stats.values()) s.dates.sort().reverse();
  return stats;
}

export type SongSort = "title" | "rested" | "recent" | "most";

/**
 * Order songs for the library. "title" keeps the given order (search ranking, then title);
 * "rested" puts songs not sung for longest first (never-sung first of all), to help rotate;
 * "recent" the opposite; "most" the most sung first.
 */
export function sortSongs<T extends { id: string; title: string }>(songs: T[], sort: SongSort, stats: Map<string, SongStats>): T[] {
  if (sort === "title") return songs;
  const last = (s: T) => stats.get(s.id)?.last ?? "";
  const count = (s: T) => stats.get(s.id)?.count ?? 0;
  const byTitle = (a: T, b: T) => a.title.localeCompare(b.title);
  const compare: Record<Exclude<SongSort, "title">, (a: T, b: T) => number> = {
    rested: (a, b) => last(a).localeCompare(last(b)) || byTitle(a, b),
    recent: (a, b) => last(b).localeCompare(last(a)) || byTitle(a, b),
    most: (a, b) => count(b) - count(a) || byTitle(a, b),
  };
  return [...songs].sort(compare[sort]);
}

const DAY_MS = 86_400_000;
/** How many just-added songs are lifted to the top of the library. */
export const PINNED_NEW_SONGS = 5;

/** Was the song added to this library in the last 24 hours? */
export function isRecentlyAdded(song: { addedAt?: string }, now = Date.now()): boolean {
  const added = song.addedAt ? Date.parse(song.addedAt) : NaN;
  return !Number.isNaN(added) && now - added >= 0 && now - added < DAY_MS;
}

/**
 * Lift the songs added in the last 24 hours (newest first, at most `max`) to the top, so a song
 * that was just made is right there to put in the playlist. The rest keep their order.
 */
export function pinNewSongs<T extends { addedAt?: string }>(songs: T[], now = Date.now(), max = PINNED_NEW_SONGS): T[] {
  const fresh = songs
    .filter((s) => isRecentlyAdded(s, now))
    .sort((a, b) => Date.parse(b.addedAt!) - Date.parse(a.addedAt!))
    .slice(0, max);
  if (fresh.length === 0) return songs;
  const pinned = new Set(fresh);
  return [...fresh, ...songs.filter((s) => !pinned.has(s))];
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** Days from `date` to `today` (both "YYYY-MM-DD"), or undefined if never. */
export function daysSince(date: string | undefined, today = localDate()): number | undefined {
  return date ? daysBetween(date, today) : undefined;
}

/**
 * "Today", "Yesterday", "5 days ago", "Last week", "3 weeks ago", "4 months ago", "Over a year ago",
 * in the app's language (Intl.RelativeTimeFormat knows each language's words and plurals).
 */
export function sungAgo(date: string | undefined, today = localDate()): string {
  const days = daysSince(date, today);
  if (days === undefined) return t("ago.never");
  if (days >= 365) return t("ago.overYear");
  const rtf = new Intl.RelativeTimeFormat(getLanguage(), { numeric: "auto" });
  const text =
    days <= 0
      ? rtf.format(0, "day")
      : days < 7
        ? rtf.format(-days, "day")
        : days < 14
          ? rtf.format(-1, "week")
          : days < 60
            ? rtf.format(-Math.floor(days / 7), "week")
            : rtf.format(-Math.floor(days / 30), "month");
  return text.charAt(0).toLocaleUpperCase(getLanguage()) + text.slice(1);
}

/** "23 Nov 2026", in the app's language. */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return formatLocalDate(new Date(y, m - 1, d), { day: "numeric", month: "short", year: "numeric" });
}
