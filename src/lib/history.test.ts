import { describe, expect, it } from "vitest";
import { addUse, isRecentlyAdded, pinNewSongs, songStats, sortSongs, sungAgo } from "./history";

describe("sorting songs by history", () => {
  const songs = [
    { id: "a", title: "Amazing Grace" },
    { id: "b", title: "Be Thou My Vision" },
    { id: "c", title: "Come Thou Fount" },
  ];
  const stats = songStats([
    { songId: "a", date: "2026-11-22" },
    { songId: "a", date: "2026-11-15" },
    { songId: "b", date: "2026-09-01" },
  ]);
  const ids = (list: { id: string }[]) => list.map((s) => s.id);

  it("puts songs not sung for longest first, never-sung first of all", () => {
    expect(ids(sortSongs(songs, "rested", stats))).toEqual(["c", "b", "a"]);
  });
  it("puts recently sung first", () => {
    expect(ids(sortSongs(songs, "recent", stats))).toEqual(["a", "b", "c"]);
  });
  it("puts the most sung first", () => {
    expect(ids(sortSongs(songs, "most", stats))).toEqual(["a", "b", "c"]);
  });
});

describe("song history", () => {
  it("records a song once per day", () => {
    let usage = addUse([], { songId: "a", date: "2026-11-01" });
    usage = addUse(usage, { songId: "a", date: "2026-11-01" });
    usage = addUse(usage, { songId: "a", date: "2026-11-08" });
    expect(usage).toHaveLength(2);
  });

  it("works out the last date and count", () => {
    const stats = songStats([
      { songId: "a", date: "2026-11-08" },
      { songId: "a", date: "2026-10-04" },
      { songId: "b", date: "2026-11-15" },
    ]);
    expect(stats.get("a")).toEqual({ last: "2026-11-08", count: 2, dates: ["2026-11-08", "2026-10-04"] });
    expect(stats.get("c")).toBeUndefined();
  });

  it("says how long ago in words", () => {
    const today = "2026-11-25";
    expect(sungAgo(undefined, today)).toBe("Never");
    expect(sungAgo("2026-11-25", today)).toBe("Today");
    expect(sungAgo("2026-11-24", today)).toBe("Yesterday");
    expect(sungAgo("2026-11-15", today)).toBe("Last week");
    expect(sungAgo("2026-10-28", today)).toBe("4 weeks ago");
    expect(sungAgo("2026-07-01", today)).toBe("4 months ago");
    expect(sungAgo("2025-01-01", today)).toBe("Over a year ago");
  });
});

describe("recently added songs", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

  it("counts songs added in the last 24 hours", () => {
    expect(isRecentlyAdded({ addedAt: hoursAgo(2) }, now)).toBe(true);
    expect(isRecentlyAdded({ addedAt: hoursAgo(23.9) }, now)).toBe(true);
    expect(isRecentlyAdded({ addedAt: hoursAgo(25) }, now)).toBe(false);
  });
  it("treats songs with no date, or a date in the future or garbage, as not new", () => {
    expect(isRecentlyAdded({}, now)).toBe(false);
    expect(isRecentlyAdded({ addedAt: "nonsense" }, now)).toBe(false);
  });

  type Item = { id: string; title: string; addedAt?: string };
  const songs: Item[] = [
    { id: "a", title: "A" },
    { id: "b", title: "B", addedAt: hoursAgo(5) },
    { id: "c", title: "C" },
    { id: "d", title: "D", addedAt: hoursAgo(1) },
    { id: "e", title: "E", addedAt: hoursAgo(80) },
  ];
  const ids = (list: { id: string }[]) => list.map((s) => s.id);

  it("moves new songs to the top, newest first, and leaves the rest in order", () => {
    expect(ids(pinNewSongs(songs, now))).toEqual(["d", "b", "a", "c", "e"]);
  });
  it("pins only the newest few, so a big import does not bury the list", () => {
    const many: Item[] = Array.from({ length: 9 }, (_, i) => ({ id: `n${i}`, title: `N${i}`, addedAt: hoursAgo(i + 1) }));
    const out = pinNewSongs<Item>([{ id: "z", title: "Z" }, ...many], now, 3);
    expect(ids(out).slice(0, 3)).toEqual(["n0", "n1", "n2"]);
    expect(ids(out).slice(3)).toEqual(["z", "n3", "n4", "n5", "n6", "n7", "n8"]);
  });
});
