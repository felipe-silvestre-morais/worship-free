import { create } from "zustand";
import { detectLanguage, isLang, isReady, setLanguage as showLanguage, t, type Lang } from "../i18n/core";
import type { StoredData } from "../lib/db";
import { addUse, localDate } from "../lib/history";
import type { Library } from "../lib/packImport";
import { defaultTemplate, firstSlot, fromTemplate, templateFromPlaylist } from "../lib/templates";
import { DEFAULT_THEME_ID, OLD_DEFAULT_THEME_ID } from "../lib/themes";
import type {
  ChurchProfile,
  ItemData,
  LibrarySlide,
  Playlist,
  PlaylistItem,
  ServiceTemplate,
  Song,
  SongList,
  SongUse,
  Theme,
} from "../lib/types";

/** A playlist item before it has an id (the store assigns one). */
export type NewItem = ItemData;

export const DEFAULT_CHURCH: ChurchProfile = {
  name: "",
  logoPosition: "bottom-right",
  logoSize: 10,
  logoOpacity: 0.85,
  defaultThemeId: DEFAULT_THEME_ID,
};

export interface AppState {
  songs: Song[];
  playlists: Playlist[];
  activePlaylistId: string;
  /** User-made themes (built-in themes live in themes.ts). */
  themes: Theme[];
  church: ChurchProfile;
  /** Slides saved for reuse in any playlist. */
  slideLibrary: LibrarySlide[];
  /** Service orders to start new playlists from. */
  templates: ServiceTemplate[];
  /** When each song was sung (recorded while presenting). */
  songUsage: SongUse[];
  /** Named lists of songs. */
  songLists: SongList[];
  /** PIN a phone must enter to use the phone remote. */
  remotePin: string;
  /** Language of the app's own words (songs and slides are never translated). */
  language: Lang;

  setRemotePin: (pin: string) => void;
  setLanguage: (language: Lang) => void;
  /** Swap in a whole library (after an import, or undoing one). */
  replaceLibrary: (library: Library) => void;

  // Church and themes
  updateChurch: (changes: Partial<ChurchProfile>) => void;
  saveTheme: (theme: Theme) => void;
  /** Deletes a theme; everything that used it falls back to the next theme in line. */
  deleteTheme: (themeId: string) => void;
  setPlaylistTheme: (playlistId: string, themeId: string | undefined) => void;

  // Songs
  saveSong: (song: Song) => void;
  deleteSong: (songId: string) => void;

  // Playlists
  createPlaylist: (name?: string) => string;
  renamePlaylist: (playlistId: string, name: string) => void;
  duplicatePlaylist: (playlistId: string) => string;
  deletePlaylist: (playlistId: string) => void;
  setActivePlaylist: (playlistId: string) => void;

  // Items in the active playlist
  addSong: (songId: string) => void;
  addText: (title: string, body: string) => void;
  addBlank: () => void;
  /** Add any kind of item; returns its new id. */
  addItem: (item: NewItem) => string;
  /** Add an item right after another one (e.g. under a section heading). */
  addItemAfter: (afterId: string, item: NewItem) => string;
  /** Put a copy of an item right after it; returns the copy's id (or undefined if there is no such item). */
  duplicateItem: (itemId: string) => string | undefined;
  /** Replace an item (matched by id) in the active playlist. */
  updateItem: (item: PlaylistItem) => void;
  removeItem: (itemId: string) => void;
  moveItem: (fromIndex: number, toIndex: number) => void;
  /** Per-playlist sequence override for a song item; undefined = use the song's own sequence. */
  setItemSequence: (itemId: string, sequence: string[] | undefined) => void;
  /** Put an item in place of an empty slot (keeps the slot's position). */
  fillSlot: (slotId: string, item: NewItem) => void;

  // Song history and lists
  recordSongUse: (songId: string, playlist?: string) => void;
  createSongList: (name: string) => string;
  renameSongList: (listId: string, name: string) => void;
  deleteSongList: (listId: string) => void;
  /** Add the song to the list, or take it out if it is there. */
  toggleSongInList: (listId: string, songId: string) => void;

  // Slides library
  /** Save a new library slide (no id) or replace one; returns its id. */
  saveLibrarySlide: (slide: { id?: string; name: string; item: NewItem }) => string;
  deleteLibrarySlide: (slideId: string) => void;
  /** Remember that an item of the active playlist belongs to a library slide (or forget it). */
  linkItemToLibrary: (itemId: string, slideId: string | undefined) => void;
  /** Overwrite every playlist slide linked to a library slide with the library's version; returns how many. */
  applyLibrarySlide: (slideId: string) => number;
  /** Copy a library slide into the active playlist (into `slotId` if given). */
  useLibrarySlide: (slideId: string, slotId?: string) => void;

  // Service templates
  saveTemplate: (template: ServiceTemplate) => void;
  deleteTemplate: (templateId: string) => void;
  /** New playlist with the template's order; returns its id and makes it active. */
  createPlaylistFromTemplate: (templateId: string, name: string) => string;
  /** Save a playlist's order as a template; returns the template id. */
  saveAsTemplate: (playlistId: string, name: string, asSlots: boolean) => string;
}

/** PIN phones must enter until the church sets its own. */
export const DEFAULT_REMOTE_PIN = "1111";
/** 4 to 8 digits. */
export const isValidPin = (pin: string) => /^\d{4,8}$/.test(pin);

const newId = () => crypto.randomUUID();
const emptyPlaylist = (name = t("playlist.newName")): Playlist => ({ id: newId(), name, items: [] });

export function activePlaylist(state: Pick<AppState, "playlists" | "activePlaylistId">): Playlist {
  return state.playlists.find((p) => p.id === state.activePlaylistId) ?? state.playlists[0];
}

/** The playlists that have slides linked to a library slide, and how many slides in each. */
export function playlistsLinkedTo(playlists: Playlist[], slideId: string): { playlist: Playlist; slides: number }[] {
  return playlists
    .map((playlist) => ({ playlist, slides: playlist.items.filter((i) => i.libraryId === slideId).length }))
    .filter((x) => x.slides > 0);
}

export function moveInArray<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

const first = emptyPlaylist(t("playlist.firstName"));

// v0 stored a single `playlist` and no songs. v2 made Paper (light) the default theme
// instead of Midnight, so a church still on the old default moves to the new one.
// v3 added music to songs (all optional, so nothing to convert).
export function migrateSaved(persisted: unknown, version: number): AppState {
  const old = { ...(persisted as { playlist?: Playlist } & Partial<AppState>) };
  if (version === 0 && old.playlist) {
    return { songs: [], playlists: [old.playlist], activePlaylistId: old.playlist.id, themes: [], church: DEFAULT_CHURCH } as unknown as AppState;
  }
  const church = { ...DEFAULT_CHURCH, ...old.church };
  if (version < 2 && church.defaultThemeId === OLD_DEFAULT_THEME_ID) church.defaultThemeId = DEFAULT_THEME_ID;
  return {
    ...old,
    songs: old.songs ?? [],
    playlists: old.playlists ?? [first],
    activePlaylistId: old.activePlaylistId ?? first.id,
    themes: old.themes ?? [],
    church,
  } as unknown as AppState;
}

/** Version of the saved data; migrateSaved brings older data up to it. */
export const DATA_VERSION = 3;

/** The parts of the state that are saved between runs (see storage.ts and lib/db.ts). */
export function storedData(s: AppState): StoredData {
  return {
    songs: s.songs,
    playlists: s.playlists,
    activePlaylistId: s.activePlaylistId,
    themes: s.themes,
    church: s.church,
    slideLibrary: s.slideLibrary,
    templates: s.templates,
    songUsage: s.songUsage,
    songLists: s.songLists,
    remotePin: s.remotePin,
    language: s.language,
  };
}

/**
 * Saved data on top of the defaults: fields added since it was saved (church settings, the
 * library, templates, history) keep their defaults, and a bad PIN goes back to 1111.
 */
export function withDefaults(saved: Partial<AppState>, current: AppState): AppState {
  const pin = typeof saved.remotePin === "string" && isValidPin(saved.remotePin) ? saved.remotePin : DEFAULT_REMOTE_PIN;
  const defined = Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)) as Partial<AppState>;
  // The first time (or a language this version doesn't have), follow the computer's language.
  const language = isLang(saved.language) && isReady(saved.language) ? saved.language : detectLanguage();
  const merged = { ...current, ...defined, church: { ...DEFAULT_CHURCH, ...saved.church }, remotePin: pin, language };
  if (merged.playlists.length === 0) merged.playlists = [emptyPlaylist(t("playlist.firstName"))];
  if (!merged.playlists.some((p) => p.id === merged.activePlaylistId)) merged.activePlaylistId = merged.playlists[0].id;
  return merged;
}

export const useAppStore = create<AppState>()(
    (set, get) => {
      /** Apply `change` to the items of the active playlist. */
      const updateItems = (change: (items: PlaylistItem[]) => PlaylistItem[]) =>
        set((s) => {
          const active = activePlaylist(s);
          return {
            playlists: s.playlists.map((p) => (p.id === active.id ? { ...p, items: change(p.items) } : p)),
          };
        });

      return {
        songs: [],
        playlists: [first],
        activePlaylistId: first.id,
        themes: [],
        church: DEFAULT_CHURCH,
        slideLibrary: [],
        templates: [defaultTemplate()],
        songUsage: [],
        songLists: [],
        remotePin: DEFAULT_REMOTE_PIN,
        language: detectLanguage(),

        setRemotePin: (pin) => set({ remotePin: pin }),
        setLanguage: (language) => {
          showLanguage(language);
          set({ language });
        },

        replaceLibrary: (library) =>
          set((s) => {
            const playlists = library.playlists.length > 0 ? library.playlists : [emptyPlaylist(t("playlist.firstName"))];
            const activePlaylistId = playlists.some((p) => p.id === s.activePlaylistId) ? s.activePlaylistId : playlists[0].id;
            return { ...library, church: { ...DEFAULT_CHURCH, ...library.church }, playlists, activePlaylistId };
          }),

        updateChurch: (changes) => set((s) => ({ church: { ...s.church, ...changes } })),

        saveTheme: (theme) =>
          set((s) => ({
            themes: s.themes.some((t) => t.id === theme.id)
              ? s.themes.map((t) => (t.id === theme.id ? theme : t))
              : [...s.themes, theme],
          })),

        deleteTheme: (themeId) =>
          set((s) => {
            const clear = <T extends { themeId?: string }>(x: T): T => (x.themeId === themeId ? { ...x, themeId: undefined } : x);
            return {
              themes: s.themes.filter((t) => t.id !== themeId),
              songs: s.songs.map(clear),
              playlists: s.playlists.map((p) => clear({ ...p, items: p.items.map(clear) })),
              church: s.church.defaultThemeId === themeId ? { ...s.church, defaultThemeId: DEFAULT_THEME_ID } : s.church,
            };
          }),

        setPlaylistTheme: (playlistId, themeId) =>
          set((s) => ({ playlists: s.playlists.map((p) => (p.id === playlistId ? { ...p, themeId } : p)) })),

        saveSong: (song) =>
          set((s) => {
            const now = new Date().toISOString();
            const before = s.songs.find((x) => x.id === song.id);
            // A song keeps the day it was added through every edit; one with no date stays "old".
            const saved = { ...song, updatedAt: now, addedAt: before ? before.addedAt : (song.addedAt ?? now) };
            return { songs: before ? s.songs.map((x) => (x.id === song.id ? saved : x)) : [...s.songs, saved] };
          }),

        deleteSong: (songId) =>
          set((s) => ({
            songs: s.songs.filter((x) => x.id !== songId),
            // Also take the song out of every playlist.
            playlists: s.playlists.map((p) => ({
              ...p,
              items: p.items.filter((i) => !(i.kind === "song" && i.songId === songId)),
            })),
            songLists: s.songLists.map((l) => ({ ...l, songIds: l.songIds.filter((id) => id !== songId) })),
          })),

        createPlaylist: (name) => {
          const playlist = emptyPlaylist(name);
          set((s) => ({ playlists: [...s.playlists, playlist], activePlaylistId: playlist.id }));
          return playlist.id;
        },

        renamePlaylist: (playlistId, name) =>
          set((s) => ({ playlists: s.playlists.map((p) => (p.id === playlistId ? { ...p, name } : p)) })),

        duplicatePlaylist: (playlistId) => {
          const source = get().playlists.find((p) => p.id === playlistId);
          if (!source) return get().activePlaylistId;
          const copy: Playlist = {
            id: newId(),
            name: t("common.copyOf", { name: source.name }),
            items: source.items.map((item) => ({ ...item, id: newId() })),
          };
          set((s) => {
            const index = s.playlists.findIndex((p) => p.id === playlistId);
            const playlists = [...s.playlists];
            playlists.splice(index + 1, 0, copy);
            return { playlists, activePlaylistId: copy.id };
          });
          return copy.id;
        },

        deletePlaylist: (playlistId) =>
          set((s) => {
            const index = s.playlists.findIndex((p) => p.id === playlistId);
            if (index < 0) return s;
            const remaining = s.playlists.filter((p) => p.id !== playlistId);
            // There is always at least one playlist.
            if (remaining.length === 0) {
              const fresh = emptyPlaylist();
              return { playlists: [fresh], activePlaylistId: fresh.id };
            }
            const activePlaylistId =
              s.activePlaylistId === playlistId
                ? remaining[Math.min(index, remaining.length - 1)].id
                : s.activePlaylistId;
            return { playlists: remaining, activePlaylistId };
          }),

        setActivePlaylist: (playlistId) => set({ activePlaylistId: playlistId }),

        // Fills the first empty song slot from a template, if there is one.
        addSong: (songId) =>
          updateItems((items) => {
            const slot = firstSlot(items, "song");
            const song: PlaylistItem = { kind: "song", id: newId(), songId };
            return slot ? items.map((i) => (i.id === slot.id ? song : i)) : [...items, song];
          }),
        addText: (title, body) => updateItems((items) => [...items, { kind: "text", id: newId(), title, body }]),
        addBlank: () => updateItems((items) => [...items, { kind: "blank", id: newId() }]),
        addItem: (item) => {
          const id = newId();
          updateItems((items) => [...items, { ...item, id } as PlaylistItem]);
          return id;
        },
        addItemAfter: (afterId, item) => {
          const id = newId();
          updateItems((items) => {
            const at = items.findIndex((i) => i.id === afterId);
            const added = { ...item, id } as PlaylistItem;
            return at < 0 ? [...items, added] : [...items.slice(0, at + 1), added, ...items.slice(at + 1)];
          });
          return id;
        },
        duplicateItem: (itemId) => {
          const source = activePlaylist(get()).items.find((i) => i.id === itemId);
          if (!source) return undefined;
          const id = newId();
          // A deep copy, so changing one never changes the other. It starts out unlinked from the slides library.
          const copy = { ...structuredClone(source), id, libraryId: undefined } as PlaylistItem;
          updateItems((items) => {
            const at = items.findIndex((i) => i.id === itemId);
            return [...items.slice(0, at + 1), copy, ...items.slice(at + 1)];
          });
          return id;
        },
        updateItem: (item) => updateItems((items) => items.map((i) => (i.id === item.id ? item : i))),
        removeItem: (itemId) => updateItems((items) => items.filter((i) => i.id !== itemId)),
        moveItem: (from, to) => updateItems((items) => moveInArray(items, from, to)),

        setItemSequence: (itemId, sequence) =>
          updateItems((items) =>
            items.map((i) =>
              i.id === itemId && i.kind === "song"
                ? { ...i, arrangement: sequence && sequence.length > 0 ? sequence : undefined }
                : i,
            ),
          ),

        fillSlot: (slotId, item) =>
          updateItems((items) => items.map((i) => (i.id === slotId ? ({ ...item, id: newId() } as PlaylistItem) : i))),

        recordSongUse: (songId, playlist) =>
          set((s) => {
            const songUsage = addUse(s.songUsage, { songId, date: localDate(), playlist });
            return songUsage === s.songUsage ? s : { songUsage };
          }),

        createSongList: (name) => {
          const list: SongList = { id: newId(), name, songIds: [] };
          set((s) => ({ songLists: [...s.songLists, list] }));
          return list.id;
        },
        renameSongList: (listId, name) =>
          set((s) => ({ songLists: s.songLists.map((l) => (l.id === listId ? { ...l, name } : l)) })),
        deleteSongList: (listId) => set((s) => ({ songLists: s.songLists.filter((l) => l.id !== listId) })),
        toggleSongInList: (listId, songId) =>
          set((s) => ({
            songLists: s.songLists.map((l) =>
              l.id !== listId
                ? l
                : {
                    ...l,
                    songIds: l.songIds.includes(songId) ? l.songIds.filter((id) => id !== songId) : [...l.songIds, songId],
                  },
            ),
          })),

        saveLibrarySlide: ({ id, name, item }) => {
          // The library keeps the slide itself, not where it was used.
          const { libraryId: _link, hidden: _hidden, ...clean } = item;
          const slide: LibrarySlide = { id: id ?? newId(), name, item: clean as ItemData, updatedAt: new Date().toISOString() };
          set((s) => ({
            slideLibrary: s.slideLibrary.some((x) => x.id === slide.id)
              ? s.slideLibrary.map((x) => (x.id === slide.id ? slide : x))
              : [...s.slideLibrary, slide],
          }));
          return slide.id;
        },
        deleteLibrarySlide: (slideId) =>
          set((s) => ({
            slideLibrary: s.slideLibrary.filter((x) => x.id !== slideId),
            // Slides that came from it are on their own now.
            playlists: s.playlists.map((p) =>
              p.items.some((i) => i.libraryId === slideId)
                ? { ...p, items: p.items.map((i) => (i.libraryId === slideId ? { ...i, libraryId: undefined } : i)) }
                : p,
            ),
          })),
        linkItemToLibrary: (itemId, slideId) =>
          updateItems((items) => items.map((i) => (i.id === itemId ? { ...i, libraryId: slideId } : i))),
        applyLibrarySlide: (slideId) => {
          const slide = get().slideLibrary.find((x) => x.id === slideId);
          if (!slide) return 0;
          let count = 0;
          set((s) => ({
            playlists: s.playlists.map((p) => ({
              ...p,
              items: p.items.map((i) => {
                if (i.libraryId !== slideId) return i;
                count++;
                // The name in each service order belongs to that playlist, like "hidden".
                return { ...structuredClone(slide.item), id: i.id, libraryId: slideId, hidden: i.hidden, orderName: i.orderName } as PlaylistItem;
              }),
            })),
          }));
          return count;
        },
        useLibrarySlide: (slideId, slotId) => {
          const slide = get().slideLibrary.find((x) => x.id === slideId);
          if (!slide) return;
          const item = { ...structuredClone(slide.item), id: newId(), libraryId: slideId } as PlaylistItem;
          updateItems((items) =>
            slotId && items.some((i) => i.id === slotId)
              ? items.map((i) => (i.id === slotId ? item : i))
              : [...items, item],
          );
        },

        saveTemplate: (template) =>
          set((s) => ({
            templates: s.templates.some((t) => t.id === template.id)
              ? s.templates.map((t) => (t.id === template.id ? template : t))
              : [...s.templates, template],
          })),
        deleteTemplate: (templateId) => set((s) => ({ templates: s.templates.filter((t) => t.id !== templateId) })),
        createPlaylistFromTemplate: (templateId, name) => {
          const template = get().templates.find((t) => t.id === templateId);
          const playlist = template ? fromTemplate(template, name) : emptyPlaylist(name);
          set((s) => ({ playlists: [...s.playlists, playlist], activePlaylistId: playlist.id }));
          return playlist.id;
        },
        saveAsTemplate: (playlistId, name, asSlots) => {
          const playlist = get().playlists.find((p) => p.id === playlistId) ?? activePlaylist(get());
          const template = templateFromPlaylist(playlist, name, asSlots);
          set((s) => ({ templates: [...s.templates, template] }));
          return template.id;
        },
      };
    },
);
