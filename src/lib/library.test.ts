import { describe, expect, it } from "vitest";
import { allTags, filterByLanguage, languagesIn, searchSongs } from "./library";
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

  it("can show only the songs with music, together with the other filters", () => {
    const music = { version: 1, intro: { mediaId: "m", length: 1, cues: [], words: [] }, sections: {} } as unknown as Song["music"];
    const some = [make("Grace", { music, tags: ["hymn"] }), make("Grace Alone", { tags: ["hymn"] }), make("Rock", { music })];
    expect(searchSongs(some, { withMusic: true }).map((s) => s.title)).toEqual(["Grace", "Rock"]);
    expect(searchSongs(some, { withMusic: true, query: "grace", tag: "hymn" }).map((s) => s.title)).toEqual(["Grace"]);
  });
});

describe("allTags", () => {
  it("lists unique tags sorted", () => {
    expect(allTags(songs)).toEqual(["hymn", "praise", "worship"]);
  });
});

describe("filterByLanguage", () => {
  const mixed = [make("A"), make("B"), make("Música", { language: "pt-BR" }), make("Canção", { language: "pt-PT" })];

  it("shows the songs in the app's language, counting the rest as hidden", () => {
    const en = filterByLanguage(mixed, "auto", "en");
    expect(en.songs.map((s) => s.title)).toEqual(["A", "B"]);
    expect(en.hidden).toBe(2);
    // Portuguese from Brazil and Portugal count as one language.
    expect(filterByLanguage(mixed, "auto", "pt-BR").songs.map((s) => s.title)).toEqual(["Música", "Canção"]);
  });

  it("is empty when no song is in the app's language, and says how many are hidden", () => {
    const result = filterByLanguage(mixed, "auto", "de");
    expect(result.songs).toHaveLength(0);
    expect(result.hidden).toBe(4);
  });

  it("can show everything, or one exact language", () => {
    expect(filterByLanguage(mixed, "all", "pt-BR").songs).toHaveLength(4);
    expect(filterByLanguage(mixed, "pt-PT", "en").songs.map((s) => s.title)).toEqual(["Canção"]);
  });

  it("counts the languages in a library, treating a missing one as English", () => {
    const old = { ...make("Old") } as Partial<Song>;
    delete old.language;
    expect(languagesIn([...mixed, old as Song])).toEqual([
      { code: "en", count: 3 },
      { code: "pt-BR", count: 1 },
      { code: "pt-PT", count: 1 },
    ]);
  });
});
