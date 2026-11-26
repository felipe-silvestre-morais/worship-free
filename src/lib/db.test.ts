import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { changesBetween, createSaver, getValue, inOrder, isEmpty, loadData, setValue, type StoredData } from "./db";
import type { Song } from "./types";

const song = (id: string, lyrics = "words"): Song => ({
  id,
  title: id,
  sections: [{ id: "v1", type: "verse", lyrics }],
  arrangement: [],
  tags: [],
  language: "en",
  licenseStatus: "licensed",
});

const base: StoredData = {
  songs: [song("a"), song("b")],
  playlists: [{ id: "p1", name: "Sunday", items: [] }],
  themes: [],
  slideLibrary: [],
  templates: [],
  songLists: [],
  songUsage: [],
  activePlaylistId: "p1",
  church: { name: "", logoPosition: "bottom-right", logoSize: 10, logoOpacity: 0.85, defaultThemeId: "builtin-paper" },
  language: "en",
  remotePin: "1111",
};

describe("only what changed is written", () => {
  it("writes one edited song, not the library", () => {
    const edited = { ...base, songs: [base.songs[0], song("b", "new words")] };
    const c = changesBetween(base, edited);
    expect(c.replaceAll).toBe(false);
    expect(c.put).toEqual({ songs: [edited.songs[1]] });
    expect(c.remove).toEqual({});
    expect(c.order).toEqual({});
    expect(c.values).toEqual({});
  });

  it("notes removals, reordering and settings", () => {
    const next = { ...base, songs: [base.songs[1]], playlists: [...base.playlists], remotePin: "2222" };
    const c = changesBetween(base, next);
    expect(c.remove).toEqual({ songs: ["a"] });
    expect(c.order).toEqual({ songs: ["b"] });
    expect(c.values).toEqual({ remotePin: "2222" });
    expect(isEmpty(changesBetween(base, base))).toBe(true);
  });

  it("keeps the saved order", () => {
    expect(inOrder([{ id: "a" }, { id: "b" }, { id: "c" }], ["c", "a"]).map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
});

describe("the database", () => {
  it("saves, reloads and keeps saving changes", async () => {
    expect(await loadData()).toBeUndefined();
    const errors: unknown[] = [];
    const saver = createSaver(2, { onError: (e) => errors.push(e) });
    await saver.save(base);

    // Several quick changes: the last one wins.
    const one = { ...base, songs: [song("b"), song("a", "changed")] };
    const two = { ...one, songs: [...one.songs, song("c")], activePlaylistId: "p1" };
    void saver.save(one);
    await saver.save(two);

    const loaded = await loadData();
    expect(errors).toEqual([]);
    expect(loaded?.version).toBe(2);
    expect(loaded?.data.songs?.map((s) => `${s.id}:${s.sections[0].lyrics}`)).toEqual(["b:words", "a:changed", "c:words"]);
    expect(loaded?.data.church).toEqual(base.church);

    await saver.save({ ...two, songs: two.songs.filter((s) => s.id !== "a") });
    expect((await loadData())?.data.songs?.map((s) => s.id)).toEqual(["b", "c"]);
  });

  it("holds a large library (far over the old 5 MB limit)", async () => {
    // A new saver knows nothing of what is saved: songs from the test above must not come back.
    const big = Array.from({ length: 4000 }, (_, i) => song(`big-${i}`, "A line of a song that is fairly long\n".repeat(40)));
    const saver = createSaver(2, { onError: (e) => { throw e; } });
    await saver.save({ ...base, songs: big });
    const loaded = await loadData();
    expect(loaded?.data.songs).toHaveLength(4000);
    expect(JSON.stringify(loaded?.data.songs).length).toBeGreaterThan(5_000_000);
  });

  it("keeps extra values such as the copy taken before an import", async () => {
    await setValue("beforeImport", { title: "x" });
    expect(await getValue("beforeImport")).toEqual({ title: "x" });
    await setValue("beforeImport", undefined);
    expect(await getValue("beforeImport")).toBeUndefined();
  });
});
