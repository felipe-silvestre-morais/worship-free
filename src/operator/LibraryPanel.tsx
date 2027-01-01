import { CalendarPlus, Check, ListPlus, Music, PanelLeftClose, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmButton, EmptyState, Popup } from "../components/ui";
import { daysSince, formatDate, isRecentlyAdded, pinNewSongs, songStats, sortSongs, sungAgo, type SongSort, type SongStats } from "../lib/history";
import { formatList, languageName } from "../i18n/core";
import { useT } from "../i18n/react";
import { allTags, filterByLanguage, firstLine, languagesIn, searchSongs } from "../lib/library";
import type { Song } from "../lib/types";
import { useAppStore } from "./appStore";
import type { ItemEditRequest } from "./ItemEditor";
import { SlideLibrary } from "./SlideLibrary";
import { tourUi, useTour } from "./tour/tourStore";

interface Props {
  onEdit: (song: Song | undefined) => void;
  onEditItem: (request: ItemEditRequest) => void;
  /** Hide the whole panel (e.g. while running the service). */
  onCollapse: () => void;
}

/** Left column: the song library and the slides library. */
export function LibraryPanel({ onEdit, onEditItem, onCollapse }: Props) {
  const songCount = useAppStore((s) => s.songs.length);
  const slideCount = useAppStore((s) => s.slideLibrary.length);
  const [tab, setTab] = useState<"songs" | "slides">("songs");
  const t = useT();

  // The guided tour can switch tabs to show each one, and puts it back afterwards.
  const tourTab = useTour((s) => tourUi(s)?.libraryTab);
  const touring = useTour((s) => s.active);
  const wasTouring = useRef(false);
  useEffect(() => {
    if (tourTab) setTab(tourTab);
  }, [tourTab]);
  useEffect(() => {
    if (wasTouring.current && !touring) setTab("songs");
    wasTouring.current = touring;
  }, [touring]);

  return (
    <section className="flex min-h-0 flex-col border-r border-line bg-surface" data-tour="library">
      <div className="flex gap-5 border-b border-line px-4 pt-3" role="tablist" aria-label={t("library.label")}>
        {(
          [
            ["songs", t("library.songs"), songCount],
            ["slides", t("library.slides"), slideCount],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            role="tab"
            data-tour={id === "slides" ? "slides-tab" : undefined}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 pb-2.5 font-serif text-[17px] font-semibold transition-colors ${
              tab === id ? "border-accent text-ink" : "border-transparent text-ink-3 hover:text-ink-2"
            }`}
          >
            {label}
            <span className="ml-1.5 font-sans text-xs font-normal text-ink-3">{count}</span>
          </button>
        ))}
        <button className="btn btn-ghost btn-icon mb-1.5 ml-auto self-center" onClick={onCollapse} title={t("library.collapse")} aria-label={t("library.collapse")}>
          <PanelLeftClose size={17} />
        </button>
      </div>
      {tab === "songs" ? <SongsTab onEdit={onEdit} /> : <SlideLibrary onEditItem={onEditItem} />}
    </section>
  );
}

/** Song rows drawn at a time; more are drawn as the list scrolls. */
const PAGE = 150;

const SORTS = [
  { value: "title", label: "library.sortTitle" },
  { value: "rested", label: "library.sortRested" },
  { value: "recent", label: "library.sortRecent" },
  { value: "most", label: "library.sortMost" },
] as const satisfies { value: SongSort; label: string }[];

/** The look of a filter button, chosen or not. */
const pill = (on: boolean) =>
  `h-7 shrink-0 rounded-full border px-3 text-xs transition-colors ${
    on ? "border-accent bg-accent-soft font-bold text-accent-text" : "border-line text-ink-2 hover:border-line-strong"
  }`;

function SongsTab({ onEdit }: { onEdit: (song: Song | undefined) => void }) {
  const songs = useAppStore((s) => s.songs);
  const songUsage = useAppStore((s) => s.songUsage);
  const songLists = useAppStore((s) => s.songLists);
  const addSong = useAppStore((s) => s.addSong);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [musicOnly, setMusicOnly] = useState(false);
  const [listId, setListId] = useState("");
  const [sort, setSort] = useState<SongSort>("title");
  // "day" shows only the songs added in the last 24 hours.
  const [added, setAdded] = useState<"any" | "day">("any");
  const appLanguage = useAppStore((s) => s.language);
  // The list starts on the app's language, and goes back to it whenever the language is changed in Settings.
  const [langMode, setLangMode] = useState<string>("auto");
  useEffect(() => setLangMode("auto"), [appLanguage]);
  const chooseLang = setLangMode;
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const t = useT();

  const list = songLists.find((l) => l.id === listId);
  const source = useMemo(() => {
    if (!list) return songs;
    const ids = new Set(list.songIds);
    return songs.filter((s) => ids.has(s.id));
  }, [songs, list]);
  const stats = useMemo(() => songStats(songUsage), [songUsage]);
  const languages = useMemo(() => languagesIn(source), [source]);
  // A language that no song has any more (a stale choice) falls back to "auto".
  const mode = langMode === "auto" || langMode === "all" || languages.some((l) => l.code === langMode) ? langMode : "auto";
  const { songs: inLanguage, hidden } = useMemo(() => filterByLanguage(source, mode, appLanguage), [source, mode, appLanguage]);
  const tags = useMemo(() => allTags(inLanguage), [inLanguage]);
  // Without any songs to play there is no button, so the filter is off too.
  const anyMusic = useMemo(() => inLanguage.some((s) => s.music), [inLanguage]);
  const withMusic = musicOnly && anyMusic;
  const visible = useMemo(() => {
    const now = Date.now();
    const found = searchSongs(inLanguage, { query, tag: tags.includes(tag) ? tag : "", withMusic });
    const sorted = sortSongs(added === "day" ? found.filter((s) => isRecentlyAdded(s, now)) : found, sort, stats);
    // Songs added today go to the top so they are easy to put in the playlist (not while searching).
    return added === "any" && query.trim() === "" ? pinNewSongs(sorted, now) : sorted;
  }, [inLanguage, query, tag, tags, withMusic, sort, stats, added]);

  // Draw the rows as the list scrolls, so a library of thousands of songs stays quick.
  const [limit, setLimit] = useState(PAGE);
  const more = useRef<HTMLLIElement>(null);
  useEffect(() => setLimit(PAGE), [visible]);
  useEffect(() => {
    const sentinel = more.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE);
    }, { root: sentinel.parentElement, rootMargin: "400px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [limit, visible]);

  const add = (song: Song) => {
    addSong(song.id);
    setJustAdded(song.id);
    setTimeout(() => setJustAdded((id) => (id === song.id ? null : id)), 1200);
  };

  return (
    <>
      <div className="px-4 pt-3 pb-3">
        <div className="mb-2.5 flex items-center gap-1.5">
          <select
            className="field min-w-0 flex-1 font-bold"
            value={list ? listId : ""}
            onChange={(e) => setListId(e.target.value)}
            aria-label={t("library.showFrom")}
          >
            <option value="">{t("backup.allSongsCount", { count: songs.length })}</option>
            {songLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name || t("lists.untitled")} ({l.songIds.length})
              </option>
            ))}
          </select>
          <div className="relative">
            <button
              className={`btn btn-icon ${menu === "lists" ? "!bg-accent-soft !text-accent-text" : ""}`}
              onClick={() => setMenu(menu === "lists" ? null : "lists")}
              title={t("lists.title")}
              aria-label={t("lists.title")}
              aria-expanded={menu === "lists"}
            >
              <Settings2 size={15} />
            </button>
            {menu === "lists" && (
              <ListsMenu
                listId={list?.id}
                onSelect={(id) => setListId(id)}
                onClose={() => setMenu(null)}
              />
            )}
          </div>
          <button className="btn btn-primary" onClick={() => onEdit(undefined)} data-tour="new-song">
            <Plus size={15} strokeWidth={2.5} /> <span className="hidden xl:inline">{t("library.newSong")}</span>
            <span className="xl:hidden">{t("library.new")}</span>
          </button>
        </div>

        <div className="relative" data-tour="song-search">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            className="field pl-9"
            placeholder={t("library.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            aria-label={t("library.search")}
          />
        </div>

        {(anyMusic || tags.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-start gap-1.5">
            {anyMusic && (
              <button
                aria-pressed={withMusic}
                onClick={() => setMusicOnly(!withMusic)}
                className={`flex items-center gap-1.5 ${pill(withMusic)}`}
              >
                <Music size={13} aria-hidden /> {t("music.hasMusic")}
              </button>
            )}
            {tags.length > 0 && (
              <div className="scroll-quiet flex max-w-full gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label={t("library.filterTag")}>
                {["", ...tags].map((tg) => (
                  <button key={tg || "all"} role="radio" aria-checked={tag === tg} onClick={() => setTag(tg)} className={pill(tag === tg)}>
                    {tg || t("library.all")}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {source.length > 0 && (
        <div className="border-t border-line bg-surface-2/60 px-4 py-1.5 text-xs text-ink-3">
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0">{t("library.language")}</span>
            <select
              className="min-w-0 rounded border-none bg-transparent py-0.5 font-bold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-accent"
              value={mode}
              onChange={(e) => chooseLang(e.target.value)}
            >
              <option value="auto">{t("library.langAuto", { language: languageName(appLanguage) })}</option>
              <option value="all">{t("library.langAll")}</option>
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {languageName(l.code)} ({l.count})
                </option>
              ))}
            </select>
          </label>
          {hidden > 0 && (
            <button className="mt-0.5 block max-w-full truncate text-left text-accent-text hover:underline" onClick={() => chooseLang("all")}>
              {t("library.langHidden", { count: hidden })}
            </button>
          )}
        </div>
      )}

      {source.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-line bg-surface-2/60 px-4 py-1.5 text-xs text-ink-3">
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0">{t("library.sortBy")}</span>
            <select
              className="min-w-[5rem] rounded border-none bg-transparent py-0.5 font-bold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-accent"
              value={sort}
              onChange={(e) => setSort(e.target.value as SongSort)}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {t(s.label)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex shrink-0 items-center gap-1" title={t("library.filterAdded")}>
            <CalendarPlus size={13} className="shrink-0" aria-hidden />
            <select
              aria-label={t("library.filterAdded")}
              className={`rounded border-none bg-transparent py-0.5 font-bold outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                added === "day" ? "text-accent-text" : "text-ink-2"
              }`}
              value={added}
              onChange={(e) => setAdded(e.target.value as "any" | "day")}
            >
              <option value="any">{t("library.addedAny")}</option>
              <option value="day">{t("library.addedDay")}</option>
            </select>
          </label>
          <span className="ml-auto w-[5.5rem] shrink-0 truncate text-right">{t("library.lastSung")}</span>
        </div>
      )}

      <ul className="scroll-quiet min-h-0 flex-1 overflow-auto px-2 py-1.5">
        {visible.slice(0, limit).map((song) => (
          <li
            key={song.id}
            className="group relative flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-surface-2"
            onDoubleClick={() => add(song)}
            title={t("library.doubleClick")}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-serif text-[15.5px] font-semibold text-ink">{song.title}</span>
                {song.music && (
                  <span className="shrink-0 text-accent-text" role="img" aria-label={t("music.hasMusic")} title={t("music.hasMusic")}>
                    <Music size={14} />
                  </span>
                )}
                {isRecentlyAdded(song) && (
                  <span className="shrink-0 rounded bg-accent-soft px-1.5 py-px text-[10px] font-bold tracking-wide text-accent-text uppercase">
                    {t("library.new")}
                  </span>
                )}
              </div>
              <div className="truncate text-[13px] text-ink-3">{song.author || firstLine(song)}</div>
            </div>
            <div
              className={`hidden shrink-0 gap-1 group-focus-within:flex group-hover:flex ${menu === song.id ? "!flex" : ""}`}
            >
              <button className="btn btn-ghost btn-icon" onClick={() => onEdit(song)} aria-label={t("library.editNamed", { title: song.title })} title={t("library.editSong")}>
                <Pencil size={15} />
              </button>
              <div className="relative">
                <button
                  className={`btn btn-ghost btn-icon ${menu === song.id ? "!bg-accent-soft !text-accent-text" : ""}`}
                  onClick={() => setMenu(menu === song.id ? null : song.id)}
                  aria-label={t("library.addNamedToList", { title: song.title })}
                  title={t("library.addToList")}
                >
                  <ListPlus size={16} />
                </button>
                {menu === song.id && <SongListsPopup songId={song.id} onClose={() => setMenu(null)} />}
              </div>
              <button className="btn btn-icon" onClick={() => add(song)} aria-label={t("library.addNamedToPlaylist", { title: song.title })} title={t("editor.addToPlaylist")}>
                <Plus size={16} strokeWidth={2.5} />
              </button>
            </div>
            <LastSung stats={stats.get(song.id)} />
            {justAdded === song.id && (
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                {t("library.added")}
              </span>
            )}
          </li>
        ))}
        {visible.length > limit && (
          <li ref={more} className="px-2 py-3 text-center text-xs text-ink-3">
            {t("library.loadingMore", { count: visible.length - limit })}
          </li>
        )}

        {songs.length === 0 && (
          <EmptyState icon={<Music size={20} />} title={t("library.emptyTitle")}>
            {t("library.emptyText")}
            <button className="btn btn-primary mt-4" onClick={() => onEdit(undefined)}>
              <Plus size={15} strokeWidth={2.5} /> {t("library.addFirst")}
            </button>
          </EmptyState>
        )}
        {list && source.length === 0 && songs.length > 0 && (
          <EmptyState icon={<ListPlus size={20} />} title={t("lists.emptyTitle", { name: list.name || t("lists.thisList") })}>
            {t("lists.emptyText")}
          </EmptyState>
        )}
        {source.length > 0 && visible.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-ink-3">
            {inLanguage.length === 0 && mode !== "all"
              ? t("library.langNone", { language: languageName(mode === "auto" ? appLanguage : mode) })
              : added === "day" && query.trim() === ""
                ? t("library.noRecent")
                : query.trim() === ""
                  ? t("slot.noMatch")
                  : t("library.noMatch", { query })}
          </li>
        )}
      </ul>
    </>
  );
}

/** "3 weeks ago", with every date in the tooltip. Songs sung in the last fortnight stand out. */
function LastSung({ stats }: { stats: SongStats | undefined }) {
  const t = useT();
  const ago = sungAgo(stats?.last);
  const days = daysSince(stats?.last);
  const recent = days !== undefined && days < 14;
  const tip = stats
    ? t("library.sungTimes", { count: stats.count, dates: formatList(stats.dates.slice(0, 8).map(formatDate)) + (stats.dates.length > 8 ? "…" : "") })
    : t("library.notSung");
  return (
    <span
      className={`w-[5.5rem] shrink-0 truncate text-right text-[12.5px] tabular-nums ${
        !stats ? "text-ink-3/70" : recent ? "font-bold text-accent-text" : "text-ink-2"
      }`}
      title={tip}
    >
      {ago}
    </span>
  );
}

/** Tick the lists a song belongs to, or start a new list with it. */
function SongListsPopup({ songId, onClose }: { songId: string; onClose: () => void }) {
  const songLists = useAppStore((s) => s.songLists);
  const toggle = useAppStore((s) => s.toggleSongInList);
  const create = useAppStore((s) => s.createSongList);
  const [name, setName] = useState("");
  const t = useT();

  const addNew = () => {
    if (!name.trim()) return;
    toggle(create(name.trim()), songId);
    setName("");
  };

  return (
    <Popup onClose={onClose}>
      <div className="px-1.5 pt-0.5 pb-1.5 text-[13px] font-bold text-ink-2">{t("lists.title")}</div>
      {songLists.length === 0 && <p className="px-1.5 pb-2 text-xs text-ink-3">{t("lists.none")}</p>}
      <ul className="max-h-56 overflow-auto">
        {songLists.map((l) => {
          const inList = l.songIds.includes(songId);
          return (
            <li key={l.id}>
              <button
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
                onClick={() => toggle(l.id, songId)}
                role="menuitemcheckbox"
                aria-checked={inList}
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    inList ? "border-accent bg-accent text-accent-ink" : "border-line-strong"
                  }`}
                >
                  {inList && <Check size={12} strokeWidth={3} />}
                </span>
                <span className="truncate">{l.name || t("lists.untitled")}</span>
                <span className="ml-auto text-xs text-ink-3">{l.songIds.length}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="mt-1.5 flex gap-1.5 border-t border-line pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          addNew();
        }}
      >
        <input
          className="field !h-8 min-w-0 flex-1 !text-sm"
          placeholder={t("lists.newList")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={t("lists.newListName")}
        />
        <button className="btn !h-8" disabled={!name.trim()}>
          {t("common.add")}
        </button>
      </form>
    </Popup>
  );
}

/** Create, rename and delete song lists. */
function ListsMenu({ listId, onSelect, onClose }: { listId?: string; onSelect: (id: string) => void; onClose: () => void }) {
  const songLists = useAppStore((s) => s.songLists);
  const create = useAppStore((s) => s.createSongList);
  const rename = useAppStore((s) => s.renameSongList);
  const remove = useAppStore((s) => s.deleteSongList);
  const current = songLists.find((l) => l.id === listId);
  const [name, setName] = useState("");
  const t = useT();

  return (
    <Popup onClose={onClose} className="w-72">
      {current && (
        <div className="mb-2 border-b border-line px-1.5 pb-3">
          <label className="mb-1 block text-[13px] font-bold text-ink-2" htmlFor="list-name">
            {t("lists.thisListLabel")}
          </label>
          <div className="flex gap-1.5">
            <input id="list-name" className="field !h-8 min-w-0 flex-1 !text-sm" value={current.name} onChange={(e) => rename(current.id, e.target.value)} />
            <ConfirmButton
              className="btn btn-ghost btn-icon !h-8 hover:!text-danger"
              heading={t("confirm.deleteNamed", { name: current.name || t("common.untitled") })}
              message={t("confirm.listText")}
              title={t("lists.deleteTitle")}
              onConfirm={() => {
                remove(current.id);
                onSelect("");
              }}
            >
              <Trash2 size={15} />
            </ConfirmButton>
          </div>
        </div>
      )}
      <form
        className="px-1.5 pb-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSelect(create(name.trim()));
          setName("");
          onClose();
        }}
      >
        <label className="mb-1 block text-[13px] font-bold text-ink-2" htmlFor="new-list">
          {t("lists.newSongList")}
        </label>
        <div className="flex gap-1.5">
          <input
            id="new-list"
            className="field !h-8 min-w-0 flex-1 !text-sm"
            placeholder={t("lists.newPlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus={!current}
          />
          <button className="btn !h-8" disabled={!name.trim()}>
            {t("common.create")}
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-3">{t("lists.howToAdd")}</p>
      </form>
    </Popup>
  );
}
