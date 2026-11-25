import { describe, expect, it } from "vitest";
import { addUse, songStats, sortSongs, sungAgo } from "./history";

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
