import { describe, expect, it } from "vitest";
import { allTags, searchSongs } from "./library";
import type { Song } from "./types";

const make = (title: string, extra: Partial<Song> = {}): Song => ({
  id: title,
  title,
  licenseStatus: "licensed",
  language: "en",
  tags: [],
  sections: [{ id: "V1", type: "verse", lyrics: `${title} first line\nsecond line` }],
  arrangement: [],
  ...extra,
});

const songs = [
  make("Zeta Song", { tags: ["praise"], sections: [{ id: "V1", type: "verse", lyrics: "Holy is the Lord" }] }),
  make("Holy Ground", { tags: ["worship"], ccliNumber: "12345" }),
  make("Alpha Hymn", { author: "Holy Writer", tags: ["praise", "hymn"] }),
];

describe("searchSongs", () => {
  it("returns everything sorted by title for an empty query", () => {
    expect(searchSongs(songs, "").map((s) => s.title)).toEqual(["Alpha Hymn", "Holy Ground", "Zeta Song"]);
  });

  it("ranks title matches before first-line and other matches", () => {
    expect(searchSongs(songs, "holy").map((s) => s.title)).toEqual(["Holy Ground", "Zeta Song", "Alpha Hymn"]);
  });

  it("ignores case and punctuation", () => {
    expect(searchSongs(songs, "HOLY, ground!").map((s) => s.title)).toEqual(["Holy Ground"]);
  });

  it("finds a song by CCLI number", () => {
    expect(searchSongs(songs, "12345").map((s) => s.title)).toEqual(["Holy Ground"]);
  });

  it("filters by tag", () => {
    expect(searchSongs(songs, { tag: "praise" }).map((s) => s.title)).toEqual(["Alpha Hymn", "Zeta Song"]);
  });
});

describe("allTags", () => {
  it("lists unique tags sorted", () => {
    expect(allTags(songs)).toEqual(["hymn", "praise", "worship"]);
  });
});
