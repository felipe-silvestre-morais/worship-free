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

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** "Today", "Yesterday", "5 days ago", "3 weeks ago", "4 months ago", "Over a year ago". */
export function sungAgo(date: string | undefined, today = localDate()): string {
  if (!date) return "Never";
  const days = daysBetween(date, today);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 14) return "Last week";
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  return "Over a year ago";
}

/** "23 Nov 2026" */
export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
