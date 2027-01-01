import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { EMPTY_PACK_DATA, mediaIdsIn, PACK_FORMAT, PACK_VERSION, PackError, readPack, writePack, type Pack, type PackData } from "./pack";
import { applyImport, planImport, selectForExport, selectSongPackage, type Library } from "./packImport";
import { BUILTIN_THEMES } from "./themes";
import type { ChurchProfile, MusicPiece, Song, SongMusic, Theme } from "./types";

const church: ChurchProfile = { name: "", logoPosition: "bottom-right", logoSize: 10, logoOpacity: 0.85, defaultThemeId: "builtin-paper" };

const song = (id: string, title: string, lyrics: string, extra: Partial<Song> = {}): Song => ({
  id,
  title,
  sections: [{ id: "v1", type: "verse", lyrics }],
  arrangement: [],
  tags: [],
  language: "en",
  licenseStatus: "licensed",
  ...extra,
});

const library = (data: Partial<Library> = {}): Library => ({ ...EMPTY_PACK_DATA, church, ...data });

const packOf = (data: Partial<PackData>, media: Pack["media"] = []): Pack => {
  const full = { ...EMPTY_PACK_DATA, ...data };
  return {
    manifest: {
      format: PACK_FORMAT,
      formatVersion: PACK_VERSION,
      title: "Test",
      createdAt: "2026-11-26T10:00:00Z",
      everything: true,
      counts: { songs: 0, playlists: 0, themes: 0, slides: 0, templates: 0, media: 0 },
    },
    data: full,
    media,
  };
};

describe("pack file", () => {
  it("round-trips data and media", () => {
    const abc = song("s1", "ABC", "Line one\nLine two");
    const pic = { id: "0123456789abcdef0123456789abcdef", name: "logo.png", type: "image/png", data: new Uint8Array([1, 2, 3]) };
    const pack = readPack(
      writePack(
        packOf(
          { songs: [abc], playlists: [{ id: "p1", name: "Sunday", items: [{ kind: "song", id: "i1", songId: "s1" }] }], church: { ...church, name: "Calvary" } },
          [pic],
        ),
      ),
    );
    expect(pack.data.songs).toEqual([abc]);
    expect(pack.data.playlists[0].items).toHaveLength(1);
    expect(pack.data.church?.name).toBe("Calvary");
    expect(pack.media).toEqual([pic]);
    expect(pack.manifest.counts).toMatchObject({ songs: 1, playlists: 1, media: 1 });
  });

  it("keeps a picture saved without a type, working the type out from the picture", () => {
    const jpeg = { id: "0123456789abcdef0123456789abcdef", name: "photo", type: "", data: new Uint8Array([0xff, 0xd8, 0xff, 1]) };
    const junk = { id: "fedcba9876543210fedcba9876543210", name: "x", type: "", data: new Uint8Array([1, 2, 3]) };
    const pack = readPack(writePack(packOf({}, [jpeg, junk])));
    expect(pack.media).toEqual([{ ...jpeg, type: "image/jpeg" }]);
  });

  it("refuses files that aren't packs or come from a newer app", () => {
    expect(() => readPack(new Uint8Array([1, 2, 3]))).toThrow(PackError);
    expect(() => readPack(zipSync({ "manifest.json": strToU8("{}") }))).toThrow(/isn't a WorshipFree pack/);
    const future = zipSync({ "manifest.json": strToU8(JSON.stringify({ format: PACK_FORMAT, formatVersion: 99 })) });
    expect(() => readPack(future)).toThrow(/newer version/);
  });

  it("leaves out malformed entries, unknown item kinds and unsafe paths", () => {
    const zip = zipSync({
      "manifest.json": strToU8(JSON.stringify({ format: PACK_FORMAT, formatVersion: 1 })),
      "songs.json": strToU8(JSON.stringify([{ id: "x" }, song("s1", "Ok", "words"), song("s1", "Duplicate id", "words")])),
      "playlists.json": strToU8(
        JSON.stringify([{ id: "p", name: "P", items: [{ kind: "song", id: "a", songId: "s1" }, { kind: "hologram", id: "b" }, { kind: "song", id: "c" }] }]),
      ),
      "media.json": strToU8(JSON.stringify([{ id: "../../evil", type: "image/png", file: "../evil" }, { id: "abcdef0123456789", type: "text/html", file: "media/abcdef0123456789" }])),
      "../evil": strToU8("x"),
    });
    const pack = readPack(zip);
    expect(pack.data.songs.map((s) => s.title)).toEqual(["Ok"]);
    expect(pack.data.playlists[0].items.map((i) => i.id)).toEqual(["a"]);
    expect(pack.media).toEqual([]);
  });

  it("drops a sung word colour that isn't a colour, and keeps the theme", () => {
    const theme = (id: string, highlight: unknown): Theme => ({ ...BUILTIN_THEMES[0], id, text: { ...BUILTIN_THEMES[0].text, highlight: highlight as string } });
    const { themes } = readPack(writePack(packOf({ themes: [theme("a", "#aa0000"), theme("b", "url(x)"), theme("c", 7)] }))).data;
    expect(themes.map((t) => [t.id, t.text.highlight])).toEqual([["a", "#aa0000"], ["b", undefined], ["c", undefined]]);
  });

  it("finds every picture and video used", () => {
    const ids = mediaIdsIn({ church: { logoMediaId: "logo" }, themes: [{ background: { mediaId: "bg", mediaName: "bg.jpg" } }], items: [{ qrImageId: "qr" }] });
    expect([...ids].sort()).toEqual(["bg", "logo", "qr"]);
  });

  it("finds the pictures on announcements, spotlights, text slides and canvas slides", () => {
    const ids = mediaIdsIn({
      playlists: [
        {
          items: [
            { kind: "announcements", entries: [{ id: "e", imageId: "notice", imageName: "bbq.jpg" }] },
            { kind: "spotlight", blocks: [{ id: "b", imageId: "spot" }] },
            { kind: "text", layout: { imageId: "old-text" }, canvas: { elements: [{ type: "image", mediaId: "canvas" }] } },
          ],
        },
      ],
    });
    expect([...ids].sort()).toEqual(["canvas", "notice", "old-text", "spot"]);
  });

  it("does not take names or other ids for pictures", () => {
    expect([...mediaIdsIn({ id: "x", songId: "s", themeId: "t", imageName: "a.jpg", mediaName: "b.jpg" })]).toEqual([]);
  });
});

const AUDIO = "00112233445566778899aabbccddeeff";
const piece = (mediaId = AUDIO, more: Partial<MusicPiece> = {}): MusicPiece => ({ mediaId, length: 9.5, cues: [{ page: 0, at: -0.9 }], ...more });
const musicFor = (body = piece()): SongMusic => ({ version: 1, intro: piece(), sections: { v1: { body, close: piece(), final: piece() } }, credits: "Piano" });
const mp3 = { id: AUDIO, name: "verse.mp3", type: "audio/mpeg", data: new Uint8Array([0x49, 0x44, 0x33, 4]) };

describe("songs with music", () => {
  const words = "Praise him, all creation, sing to him a new song";

  it("carries a song's music and audio through a package", () => {
    const hymn = song("s1", "Hymn", words, { music: musicFor() });
    const pack = readPack(writePack(packOf({ songs: [hymn] }, [mp3])));
    expect(pack.data.songs).toEqual([hymn]);
    expect(pack.media).toEqual([mp3]);
  });

  it("carries word times and count-in beats", () => {
    const music = musicFor(piece(AUDIO, { words: [{ page: 0, word: 0, at: 0, end: 1.5 }], count: [-2.4, -1.6, -0.8] }));
    const [read] = readPack(writePack(packOf({ songs: [song("s1", "Hymn", words, { music })] }))).data.songs;
    expect(read.music).toEqual(music);
  });

  it("doesn't count music files as pictures or videos", () => {
    expect(readPack(writePack(packOf({}, [mp3]))).manifest.counts.media).toBe(0);
  });

  it("marks only packages with audio as version 2", () => {
    expect(readPack(writePack(packOf({}, [mp3]))).manifest.formatVersion).toBe(2);
    expect(readPack(writePack(packOf({ songs: [song("s1", "Hymn", words)] }))).manifest.formatVersion).toBe(1);
  });

  it.each([
    ["another version", { version: 9 }],
    ["a length that is not a number", musicFor(piece(AUDIO, { length: "x" as unknown as number }))],
    ["a negative length", musicFor(piece(AUDIO, { length: -1 }))],
    ["an absurd length", musicFor(piece(AUDIO, { length: 1e9 }))],
    ["a cue without a time", musicFor(piece(AUDIO, { cues: [{ page: 0, at: NaN }] }))],
    ["no sections", { ...musicFor(), sections: undefined }],
    ["a word that ends before it starts", musicFor(piece(AUDIO, { words: [{ page: 0, word: 0, at: 2, end: 1 }] }))],
    ["a word without a time", musicFor(piece(AUDIO, { words: [{ page: 0, word: 0, at: "1" as unknown as number, end: 2 }] }))],
    ["a word without a place", musicFor(piece(AUDIO, { words: [{ page: 0, word: -1, at: 1, end: 2 }] }))],
    ["too many words", musicFor(piece(AUDIO, { words: Array.from({ length: 501 }, () => ({ page: 0, word: 0, at: 0, end: 1 })) }))],
    ["words that are not a list", musicFor(piece(AUDIO, { words: "x" as unknown as [] }))],
    ["count-in beats out of order", musicFor(piece(AUDIO, { count: [-1, -2, -3] }))],
    ["too many count-in beats", musicFor(piece(AUDIO, { count: [-9, -8, -7, -6, -5, -4, -3, -2, -1] }))],
  ])("drops malformed music but keeps the song: %s", (_what, music) => {
    const [read] = readPack(writePack(packOf({ songs: [song("s1", "Hymn", words, { music: music as SongMusic })] }))).data.songs;
    expect(read.music).toBeUndefined();
    expect(read.sections[0].lyrics).toBe(words);
  });

  it("never pairs a song with music with a plain one by words, title or CCLI number", () => {
    const plain = song("a", "Hymn", words, { ccliNumber: "7" });
    const scored = song("b", "Hymn", words, { ccliNumber: "7", music: musicFor() });
    for (const [here, inFile] of [[plain, scored], [scored, plain]])
      for (const mode of ["full", "package"] as const)
        expect(planImport(library({ songs: [here] }), { ...EMPTY_PACK_DATA, songs: [inFile] }, mode)).toMatchObject({ conflicts: [], added: { song: 1 } });
  });

  it("still pairs two copies that both have music", () => {
    const here = library({ songs: [song("a", "Hymn", words, { music: musicFor() })] });
    const inFile = { ...EMPTY_PACK_DATA, songs: [song("b", "Hymn", words, { music: musicFor() })] };
    expect(planImport(here, inFile).same.song).toBe(1);
  });

  it("sees corrected music as a change", () => {
    const here = library({ songs: [song("a", "Hymn", words, { music: musicFor() })] });
    const corrected = { ...EMPTY_PACK_DATA, songs: [song("a", "Hymn", words, { music: musicFor(piece("ffeeddccbbaa99887766554433221100")) })] };
    const plan = planImport(here, corrected);
    expect(plan.same.song).toBe(0);
    expect(plan.conflicts).toHaveLength(1);
  });

  it("adds a shared song once", () => {
    const hymn = (id: string) => song(id, `Hymn ${id}`, `${words} ${id}`, { music: musicFor() });
    const add = (lib: Library, ids: string[]) =>
      applyImport(lib, { ...EMPTY_PACK_DATA, songs: ids.map(hymn) }, { choices: {}, useChurch: false, mode: "package" }).library;
    expect(add(add(library(), ["a", "b"]), ["a", "c"]).songs.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });
});

describe("importing without duplicates", () => {
  it("links the same song made separately on two computers", () => {
    // Computer A and computer B both typed in "ABC" with the same words.
    const mine = library({ songs: [song("a-1", "ABC", "Praise him, all creation")] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("b-1", "abc!", "Praise him, all creation")], playlists: [{ id: "p", name: "Sunday", items: [{ kind: "song" as const, id: "i", songId: "b-1" }] }] };
    // The titles differ only in capitals and punctuation, so nothing needs asking.
    expect(planImport(mine, theirs)).toMatchObject({ conflicts: [], same: { song: 1 } });
    const { library: after } = applyImport(mine, theirs, { choices: {}, useChurch: false });
    expect(after.songs.map((s) => s.id)).toEqual(["a-1"]);
  });

  it("treats identical songs as already here", () => {
    const mine = library({ songs: [song("a-1", "ABC", "Praise him")] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("b-1", "ABC", "Praise him")], playlists: [{ id: "p", name: "Sunday", items: [{ kind: "song" as const, id: "i", songId: "b-1" }] }] };
    const plan = planImport(mine, theirs);
    expect(plan.conflicts).toEqual([]);
    expect(plan.same.song).toBe(1);
    const { library: after } = applyImport(mine, theirs, { choices: {}, useChurch: false });
    expect(after.songs).toHaveLength(1);
    // The imported playlist points at this computer's copy.
    expect(after.playlists.find((p) => p.id === "p")?.items[0]).toMatchObject({ songId: "a-1" });
  });

  it("dates imported songs from the day they arrived here, and keeps the date of ones replaced", () => {
    const mine = library({ songs: [song("a-1", "ABC", "My words", { addedAt: "2026-01-01T00:00:00Z" }), song("a-2", "Old", "Old words")] });
    const theirs = {
      ...EMPTY_PACK_DATA,
      songs: [
        song("b-1", "ABC", "Their words", { addedAt: "2020-01-01T00:00:00Z" }),
        song("b-2", "Old", "Different words", { addedAt: "2020-01-01T00:00:00Z" }),
        song("b-3", "Brand new", "New words", { addedAt: "2020-01-01T00:00:00Z" }),
      ],
    };
    const { library: after } = applyImport(mine, theirs, { all: "replace", choices: {}, useChurch: false });
    const byTitle = (title: string) => after.songs.find((s) => s.title === title)!;
    expect(byTitle("ABC").addedAt).toBe("2026-01-01T00:00:00Z");
    expect(byTitle("Old").addedAt).toBeUndefined();
    const added = Date.parse(byTitle("Brand new").addedAt!);
    expect(Math.abs(Date.now() - added)).toBeLessThan(60_000);
  });

  it("asks when a song of the same title has different words, and does what was chosen", () => {
    const mine = library({ songs: [song("a-1", "ABC", "My words")] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("b-1", "ABC", "Their words")] };
    const plan = planImport(mine, theirs);
    expect(plan.conflicts).toMatchObject([{ key: "song:b-1", kind: "song", reason: "Same title", suggested: "keep" }]);

    const keep = applyImport(mine, theirs, { choices: {}, useChurch: false }).library.songs;
    expect(keep.map((s) => s.sections[0].lyrics)).toEqual(["My words"]);

    const replace = applyImport(mine, theirs, { choices: { "song:b-1": "replace" }, useChurch: false }).library.songs;
    expect(replace).toMatchObject([{ id: "a-1", sections: [{ lyrics: "Their words" }] }]);

    const both = applyImport(mine, theirs, { choices: { "song:b-1": "both" }, useChurch: false }).library.songs;
    expect(both.map((s) => s.sections[0].lyrics)).toEqual(["My words", "Their words"]);
  });

  it("does not mix up different songs that share a title", () => {
    const mine = library({ songs: [song("a-1", "Holy", "One set of words", { author: "Writer One" })] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("b-1", "Holy", "Other words", { author: "Writer Two" })] };
    expect(planImport(mine, theirs)).toMatchObject({ conflicts: [], added: { song: 1 } });
  });

  it("matches by CCLI number even when the title is spelt differently", () => {
    const mine = library({ songs: [song("a-1", "Ten Thousand Reasons", "x", { ccliNumber: "6016351" })] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("b-1", "10,000 Reasons (Bless the Lord)", "y", { ccliNumber: "6016351" })] };
    expect(planImport(mine, theirs).conflicts).toMatchObject([{ reason: "Same CCLI song number" }]);
  });

  it("suggests the newer copy of a song edited on the other computer", () => {
    const mine = library({ songs: [song("s", "ABC", "old", { updatedAt: "2026-01-01T00:00:00Z" })] });
    const theirs = { ...EMPTY_PACK_DATA, songs: [song("s", "ABC", "new", { updatedAt: "2026-02-01T00:00:00Z" })] };
    expect(planImport(mine, theirs).conflicts).toMatchObject([{ suggested: "replace", incomingNewer: true }]);
  });

  it("restoring a backup twice adds nothing the second time", () => {
    const backup = {
      ...EMPTY_PACK_DATA,
      songs: [song("s1", "ABC", "words")],
      playlists: [{ id: "p1", name: "Sunday service", items: [{ kind: "song" as const, id: "i1", songId: "s1" }] }],
      templates: [{ id: "t1", name: "Sunday", items: [] }],
    };
    // A fresh computer has an empty "Sunday service": the backup's one takes its place.
    const fresh = library({ playlists: [{ id: "new", name: "Sunday service", items: [] }] });
    const once = applyImport(fresh, backup, { choices: {}, useChurch: true }).library;
    expect(once.playlists.map((p) => p.id)).toEqual(["p1"]);
    const twice = applyImport(once, backup, { choices: {}, useChurch: true });
    expect(twice.added).toBe(0);
    expect(twice.library.songs).toHaveLength(1);
    expect(twice.library.playlists).toHaveLength(1);
    expect(twice.library.templates).toHaveLength(1);
  });

  it("keeps playlist slides linked to their own library slide when it gets a new id here", () => {
    const welcome = { kind: "text" as const, title: "Welcome", body: "" };
    const mine = { id: "lib1", name: "Welcome", item: { ...welcome, body: "Mine" }, updatedAt: "2026-01-01" };
    const theirs = { id: "lib1", name: "Welcome", item: { ...welcome, body: "Theirs" }, updatedAt: "2026-01-01" };
    const backup = {
      ...EMPTY_PACK_DATA,
      slideLibrary: [theirs],
      playlists: [{ id: "p1", name: "Evening", items: [{ ...theirs.item, id: "i1", libraryId: "lib1" }] }],
      templates: [{ id: "t1", name: "Evening", items: [{ ...theirs.item, libraryId: "lib1" }] }],
    };
    const result = applyImport(library({ slideLibrary: [mine] }), backup, { all: "both", choices: {}, useChurch: false }).library;
    const copy = result.slideLibrary.find((s) => s.id !== "lib1")!;
    expect(copy.item).toMatchObject({ body: "Theirs" });
    // Updating "my" Welcome must not overwrite the imported playlist's slide, and vice versa.
    expect(result.playlists.find((p) => p.id === "p1")!.items[0].libraryId).toBe(copy.id);
    expect(result.templates.find((t) => t.id === "t1")!.items[0].libraryId).toBe(copy.id);
  });

  it("takes the church settings only when asked", () => {
    const pack = { ...EMPTY_PACK_DATA, church: { name: "Calvary Church" } };
    expect(applyImport(library(), pack, { choices: {}, useChurch: false }).library.church.name).toBe("");
    expect(applyImport(library(), pack, { choices: {}, useChurch: true }).library.church.name).toBe("Calvary Church");
  });
});

describe("song packages", () => {
  it("matches by title or CCLI number: skips exact copies, and one decision covers the rest", () => {
    const mine = library({
      songs: [
        song("a", "Amazing Grace", "my words"),
        song("b", "Ten Thousand Reasons", "x", { ccliNumber: "6016351" }),
        song("c", "Holy", "same words"),
      ],
    });
    const pkg = {
      ...EMPTY_PACK_DATA,
      songs: [
        song("p1", "amazing grace!", "different words"), // same title, different words
        song("p2", "10,000 Reasons", "y", { ccliNumber: "6016351" }), // same CCLI number, different words
        song("p3", "Holy", "same words"), // exactly the same: skipped without asking
        song("p4", "A New Song", "z"), // new
      ],
    };
    const plan = planImport(mine, pkg, "package");
    expect(plan).toMatchObject({ added: { song: 1 }, same: { song: 1 } });
    expect(plan.conflicts.map((c) => c.name)).toEqual(["amazing grace!", "10,000 Reasons"]);

    const replaced = applyImport(mine, pkg, { all: "replace", choices: {}, useChurch: false, mode: "package" }).library.songs;
    expect(replaced.map((s) => `${s.id}:${s.sections[0].lyrics}`)).toEqual(["a:different words", "b:y", "c:same words", "p4:z"]);

    const both = applyImport(mine, pkg, { all: "both", choices: {}, useChurch: false, mode: "package" }).library.songs;
    expect(both.map((s) => s.sections[0].lyrics)).toEqual(["my words", "x", "same words", "different words", "y", "z"]);
  });

  it("one decision applies to backups too", () => {
    const mine = library({ songs: [song("s1", "A", "mine"), song("s2", "B", "mine")] });
    const file = { ...EMPTY_PACK_DATA, songs: [song("s1", "A", "theirs"), song("s2", "B", "theirs")] };
    expect(planImport(mine, file).conflicts).toHaveLength(2);
    const after = applyImport(mine, file, { all: "replace", choices: {}, useChurch: false }).library.songs;
    expect(after.map((s) => s.sections[0].lyrics)).toEqual(["theirs", "theirs"]);
  });

  it("an updated package adds its new songs to the song list already here", () => {
    const list = { id: "xmas", name: "Christmas", songIds: ["c1"] };
    const mine = library({ songs: [song("c1", "Silent Night", "a")], songLists: [list] });
    const pkg = { ...EMPTY_PACK_DATA, songs: [song("c1", "Silent Night", "a"), song("c2", "Joy to the World", "b")], songLists: [{ ...list, songIds: ["c1", "c2"] }] };
    const plan = planImport(mine, pkg, "package");
    expect(plan.conflicts).toEqual([]);
    const after = applyImport(mine, pkg, { choices: {}, useChurch: false, mode: "package" }).library;
    expect(after.songLists).toEqual([{ ...list, songIds: ["c1", "c2"] }]);
  });

  it("holds just the chosen songs, without themes or history", () => {
    const lib = library({
      songs: [song("a", "A", "a", { tags: ["christmas"], themeId: "mine" }), song("b", "B", "b")],
      songLists: [{ id: "l", name: "List", songIds: ["b"] }],
      songUsage: [{ songId: "a", date: "2026-11-01" }],
    });
    const tagged = selectSongPackage(lib, { by: "tag", tag: "christmas" }).songs;
    expect(tagged.map((s) => s.id)).toEqual(["a"]);
    expect(tagged[0]).not.toHaveProperty("themeId");
    expect(selectSongPackage(lib, { by: "list", listId: "l" })).toMatchObject({ songs: [{ id: "b" }], songLists: [{ id: "l" }], songUsage: [] });
    expect(selectSongPackage(lib, { by: "all" }).songs).toHaveLength(2);
  });

  it("installs 10,000 songs into a library of 10,000 in moments", () => {
    const lyrics = (i: number) => `Verse words for song number ${i}\nwith a second line\nand a third line to make it realistic`;
    const mine = library({ songs: Array.from({ length: 10_000 }, (_, i) => song(`mine-${i}`, `Song ${i}`, lyrics(i))) });
    // Half the package is already here (same titles), half is new.
    const pkg = { ...EMPTY_PACK_DATA, songs: Array.from({ length: 10_000 }, (_, i) => song(`pkg-${i}`, `Song ${i + 5_000}`, lyrics(i + 5_000))) };
    for (const mode of ["package", "full"] as const) {
      const start = performance.now();
      const plan = planImport(mine, pkg, mode);
      const after = applyImport(mine, pkg, { choices: {}, useChurch: false, mode }).library;
      const ms = performance.now() - start;
      expect(plan.added.song).toBe(5_000);
      expect(after.songs).toHaveLength(15_000);
      expect(ms).toBeLessThan(5_000);
      console.log(`${mode}: planned and installed 10,000 songs into 10,000 in ${Math.round(ms)} ms`);
    }
  });
});

describe("choosing what to share", () => {
  it("brings the songs and themes a playlist uses", () => {
    const lib = library({
      songs: [song("s1", "A", "a", { themeId: "t1" }), song("s2", "B", "b")],
      themes: [{ id: "t1", name: "Mine", background: { type: "solid", color: "#000", color2: "#000", angle: 0, overlay: 0 }, text: { font: "sans", color: "#fff", shadow: false, align: "center", uppercase: false, scale: 1 }, showLogo: true }],
      playlists: [{ id: "p1", name: "Sunday", items: [{ kind: "song", id: "i", songId: "s1" }] }, { id: "p2", name: "Other", items: [] }],
    });
    const data = selectForExport(lib, { everything: false, playlistIds: ["p1"], allSongs: false, themes: false, slideLibrary: false, templates: false, church: false });
    expect(data.playlists.map((p) => p.id)).toEqual(["p1"]);
    expect(data.songs.map((s) => s.id)).toEqual(["s1"]);
    expect(data.themes.map((t) => t.id)).toEqual(["t1"]);
    expect(data.church).toBeUndefined();
  });
});
