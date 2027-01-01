import { beforeEach, describe, expect, it } from "vitest";
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from "../lib/themes";
import type { PlaylistItem, Song } from "../lib/types";
import { activePlaylist, DATA_VERSION, DEFAULT_REMOTE_PIN, isValidPin, migrateSaved, moveInArray, playlistsLinkedTo, useAppStore, type AppState } from "./appStore";

const initial = useAppStore.getState();
const store = () => useAppStore.getState();
const active = () => activePlaylist(store());

const song = (id: string): Song => ({
  id,
  title: id,
  licenseStatus: "licensed",
  language: "en",
  tags: [],
  sections: [{ id: "V1", type: "verse", lyrics: "a" }],
  arrangement: [],
});

beforeEach(() => {
  useAppStore.setState(initial, true);
});

describe("playlists", () => {
  it("creates a playlist and makes it active", () => {
    const id = store().createPlaylist("Evening");
    expect(store().activePlaylistId).toBe(id);
    expect(active().name).toBe("Evening");
    expect(store().playlists).toHaveLength(2);
  });

  it("renames a playlist", () => {
    store().renamePlaylist(active().id, "Easter");
    expect(active().name).toBe("Easter");
  });

  it("duplicates a playlist with new item ids, right after the original", () => {
    store().addBlank();
    const originalId = active().id;
    const originalItemId = active().items[0].id;
    store().createPlaylist("Other");
    store().duplicatePlaylist(originalId);

    expect(store().playlists.map((p) => p.name)).toEqual(["Sunday service", "Sunday service (copy)", "Other"]);
    expect(active().name).toBe("Sunday service (copy)");
    expect(active().items).toHaveLength(1);
    expect(active().items[0].id).not.toBe(originalItemId);
  });

  it("deleting the active playlist selects its neighbour", () => {
    const a = active().id;
    const b = store().createPlaylist("B");
    store().createPlaylist("C");
    store().setActivePlaylist(b);
    store().deletePlaylist(b);
    expect(store().playlists).toHaveLength(2);
    expect(active().name).toBe("C");
    store().deletePlaylist(active().id);
    expect(store().activePlaylistId).toBe(a);
  });

  it("always keeps at least one playlist", () => {
    store().deletePlaylist(active().id);
    expect(store().playlists).toHaveLength(1);
    expect(active()).toBeDefined();
  });
});

describe("playlist items", () => {
  it("adds items to the active playlist only", () => {
    store().addSong("s1");
    store().createPlaylist("Other");
    store().addText("Welcome", "Hello");
    expect(store().playlists[0].items.map((i) => i.kind)).toEqual(["song"]);
    expect(active().items.map((i) => i.kind)).toEqual(["text"]);
  });

  it("reorders items", () => {
    store().addSong("a");
    store().addSong("b");
    store().addSong("c");
    store().moveItem(0, 2);
    expect(active().items.map((i) => (i.kind === "song" ? i.songId : ""))).toEqual(["b", "c", "a"]);
  });

  it("sets and clears a sequence override", () => {
    store().addSong("a");
    const itemId = active().items[0].id;
    store().setItemSequence(itemId, ["V1", "C"]);
    expect(active().items[0]).toMatchObject({ arrangement: ["V1", "C"] });
    store().setItemSequence(itemId, []);
    expect(active().items[0]).toMatchObject({ arrangement: undefined });
  });
});

describe("songs", () => {
  it("adds, updates and stamps songs", () => {
    store().saveSong(song("s1"));
    store().saveSong({ ...song("s1"), title: "Renamed" });
    expect(store().songs).toHaveLength(1);
    expect(store().songs[0].title).toBe("Renamed");
    expect(store().songs[0].updatedAt).toBeTruthy();
  });

  it("remembers when a song was added, and keeps that through edits", () => {
    store().saveSong(song("s1"));
    const added = store().songs[0].addedAt;
    expect(added).toBeTruthy();
    store().saveSong({ ...song("s1"), title: "Renamed" });
    expect(store().songs[0].addedAt).toBe(added);
  });

  it("does not make an older song with no date look new when it is edited", () => {
    useAppStore.setState({ songs: [song("old")] });
    store().saveSong({ ...song("old"), title: "Edited" });
    expect(store().songs[0].addedAt).toBeUndefined();
  });

  it("deleting a song removes it from every playlist", () => {
    store().saveSong(song("s1"));
    store().addSong("s1");
    store().addBlank();
    store().createPlaylist("Other");
    store().addSong("s1");
    store().deleteSong("s1");
    expect(store().songs).toEqual([]);
    expect(store().playlists.map((p) => p.items.length)).toEqual([1, 0]);
  });
});

describe("duplicating a slide", () => {
  it("puts an independent copy right after the slide", () => {
    const id = store().addItem({ kind: "text", title: "Welcome", body: "Hello", canvas: { elements: [] } } as never);
    store().addBlank();
    const copyId = store().duplicateItem(id);
    const items = active().items;
    expect(items.map((i) => i.kind)).toEqual(["text", "text", "blank"]);
    expect(items[1].id).toBe(copyId);
    expect(copyId).not.toBe(id);
    // Changing the copy leaves the original alone.
    store().updateItem({ ...items[1], title: "Changed" } as never);
    expect((active().items[0] as { title: string }).title).toBe("Welcome");
  });

  it("starts the copy unlinked from the slides library", () => {
    const id = store().addItem({ kind: "blank", libraryId: "lib-1" } as never);
    const copyId = store().duplicateItem(id)!;
    expect(active().items.find((i) => i.id === id)?.libraryId).toBe("lib-1");
    expect(active().items.find((i) => i.id === copyId)?.libraryId).toBeUndefined();
  });

  it("does nothing for a slide that isn't there", () => {
    expect(store().duplicateItem("nope")).toBeUndefined();
  });
});

describe("other slides", () => {
  it("adds and updates any kind of item", () => {
    const id = store().addItem({ kind: "image", mediaId: "m1", fit: "contain" });
    expect(active().items[0]).toMatchObject({ id, kind: "image", mediaId: "m1" });
    store().updateItem({ id, kind: "image", mediaId: "m1", fit: "cover", caption: "Hi", themeId: "t" });
    expect(active().items[0]).toMatchObject({ fit: "cover", caption: "Hi", themeId: "t" });
  });
});

describe("slides library links", () => {
  const welcome = { kind: "scripture", reference: "John 1:1", text: "In the beginning" } as const;

  it("a slide taken from the library remembers where it came from", () => {
    const slideId = store().saveLibrarySlide({ name: "Welcome", item: welcome });
    store().useLibrarySlide(slideId);
    expect(active().items[0].libraryId).toBe(slideId);
    expect(store().slideLibrary[0].item).not.toHaveProperty("libraryId");
  });

  it("saving to the library never stores the link or the hidden flag", () => {
    const slideId = store().saveLibrarySlide({ name: "Welcome", item: { ...welcome, libraryId: "x", hidden: true } });
    expect(store().slideLibrary.find((s) => s.id === slideId)!.item).toEqual(welcome);
  });

  it("applying a library slide overwrites every linked slide, in every playlist, and keeps ids and hidden", () => {
    const slideId = store().saveLibrarySlide({ name: "Welcome", item: welcome });
    store().useLibrarySlide(slideId);
    const first = active().items[0];
    store().updateItem({ ...first, hidden: true, orderName: "Opening words" } as PlaylistItem);
    store().createPlaylist("Other");
    store().useLibrarySlide(slideId);
    store().addItem({ ...welcome }); // not linked: stays as it is

    store().saveLibrarySlide({ id: slideId, name: "Welcome", item: { ...welcome, text: "New words" } });
    expect(playlistsLinkedTo(store().playlists, slideId).map((x) => x.slides)).toEqual([1, 1]);
    expect(store().applyLibrarySlide(slideId)).toBe(2);

    const [a, b] = store().playlists;
    expect(a.items[0]).toMatchObject({ id: first.id, text: "New words", hidden: true, orderName: "Opening words", libraryId: slideId });
    expect(b.items[0]).toMatchObject({ text: "New words", libraryId: slideId });
    expect(b.items[1]).toMatchObject({ text: "In the beginning" });
  });

  it("deleting a library slide unlinks the slides that came from it", () => {
    const slideId = store().saveLibrarySlide({ name: "Welcome", item: welcome });
    store().useLibrarySlide(slideId);
    store().deleteLibrarySlide(slideId);
    expect(active().items[0].libraryId).toBeUndefined();
    expect(active().items[0]).toMatchObject({ text: "In the beginning" });
  });

  it("linkItemToLibrary links and unlinks an item", () => {
    const id = store().addItem(welcome);
    store().linkItemToLibrary(id, "lib");
    expect(active().items[0].libraryId).toBe("lib");
    store().linkItemToLibrary(id, undefined);
    expect(active().items[0].libraryId).toBeUndefined();
  });
});

describe("themes and church", () => {
  const theme = { ...BUILTIN_THEMES[0], id: "mine", name: "Mine", builtIn: undefined };

  it("saves and updates custom themes", () => {
    store().saveTheme(theme);
    store().saveTheme({ ...theme, name: "Renamed" });
    expect(store().themes.map((t) => t.name)).toEqual(["Renamed"]);
  });

  it("deleting a theme clears it everywhere it was used", () => {
    store().saveTheme(theme);
    store().saveSong({ ...song("s1"), themeId: "mine" });
    store().addItem({ kind: "blank", themeId: "mine" });
    store().setPlaylistTheme(active().id, "mine");
    store().updateChurch({ defaultThemeId: "mine" });

    store().deleteTheme("mine");
    expect(store().themes).toEqual([]);
    expect(store().songs[0].themeId).toBeUndefined();
    expect(active().themeId).toBeUndefined();
    expect(active().items[0].themeId).toBeUndefined();
    expect(store().church.defaultThemeId).toBe(DEFAULT_THEME_ID);
  });

  it("updates the church profile partially", () => {
    store().updateChurch({ name: "Grace Church", ccliLicence: "123" });
    expect(store().church).toMatchObject({ name: "Grace Church", ccliLicence: "123", logoPosition: "bottom-right" });
  });
});

describe("moveInArray", () => {
  it("moves up and down and ignores bad indexes", () => {
    expect(moveInArray([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(moveInArray([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveInArray([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
  });
});

describe("saved data from older versions", () => {
  const migrate = (saved: unknown, version: number) => migrateSaved(saved, version) as Partial<AppState>;

  it("moves churches on the old default theme to Paper (light), and keeps everything else", () => {
    const library = [{ id: "l", name: "Welcome", item: { kind: "blank" }, updatedAt: "" }];
    const old = migrate({ songs: [], playlists: [], church: { defaultThemeId: "builtin-midnight" }, slideLibrary: library }, 1);
    expect(old.church?.defaultThemeId).toBe(DEFAULT_THEME_ID);
    expect(old.slideLibrary).toEqual(library);
    const chosen = migrate({ church: { defaultThemeId: "builtin-ocean" } }, 1);
    expect(chosen.church?.defaultThemeId).toBe("builtin-ocean");
  });

  it("keeps songs when moving from version 2", () => {
    expect(migrate({ songs: [song("s1")], playlists: [] }, 2).songs).toHaveLength(1);
    expect(DATA_VERSION).toBe(3);
  });

  it("starts with the PIN 1111", () => {
    expect(store().remotePin).toBe(DEFAULT_REMOTE_PIN);
    expect(DEFAULT_REMOTE_PIN).toBe("1111");
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("12a4")).toBe(false);
    expect(isValidPin("123")).toBe(false);
  });
});
