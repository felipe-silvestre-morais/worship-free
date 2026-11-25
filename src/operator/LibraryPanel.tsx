import { Check, ListPlus, Music, Pencil, Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmButton, EmptyState, Popup } from "../components/ui";
import { formatDate, songStats, sortSongs, sungAgo, type SongSort, type SongStats } from "../lib/history";
import { allTags, firstLine, searchSongs } from "../lib/library";
import type { Song } from "../lib/types";
import { useAppStore } from "./appStore";
import type { ItemEditRequest } from "./ItemEditor";
import { SlideLibrary } from "./SlideLibrary";

interface Props {
  onEdit: (song: Song | undefined) => void;
  onEditItem: (request: ItemEditRequest) => void;
}

/** Left column: the song library and the slides library. */
export function LibraryPanel({ onEdit, onEditItem }: Props) {
  const songCount = useAppStore((s) => s.songs.length);
  const slideCount = useAppStore((s) => s.slideLibrary.length);
  const [tab, setTab] = useState<"songs" | "slides">("songs");

  return (
    <section className="flex min-h-0 flex-col border-r border-line bg-surface">
      <div className="flex gap-5 border-b border-line px-4 pt-3" role="tablist" aria-label="Library">
        {(
          [
            ["songs", "Songs", songCount],
            ["slides", "Slides", slideCount],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            role="tab"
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
      </div>
      {tab === "songs" ? <SongsTab onEdit={onEdit} /> : <SlideLibrary onEditItem={onEditItem} />}
    </section>
  );
}

const SORTS: { value: SongSort; label: string }[] = [
  { value: "title", label: "Title" },
  { value: "rested", label: "Longest since sung" },
  { value: "recent", label: "Recently sung" },
  { value: "most", label: "Most sung" },
];

function SongsTab({ onEdit }: { onEdit: (song: Song | undefined) => void }) {
  const songs = useAppStore((s) => s.songs);
  const songUsage = useAppStore((s) => s.songUsage);
  const songLists = useAppStore((s) => s.songLists);
  const addSong = useAppStore((s) => s.addSong);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [listId, setListId] = useState("");
  const [sort, setSort] = useState<SongSort>("title");
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);

  const list = songLists.find((l) => l.id === listId);
  const source = useMemo(() => (list ? songs.filter((s) => list.songIds.includes(s.id)) : songs), [songs, list]);
  const stats = useMemo(() => songStats(songUsage), [songUsage]);
  const tags = useMemo(() => allTags(source), [source]);
  const visible = useMemo(
    () => sortSongs(searchSongs(source, { query, tag: tags.includes(tag) ? tag : "" }), sort, stats),
    [source, query, tag, tags, sort, stats],
  );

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
            aria-label="Show songs from"
          >
            <option value="">All songs ({songs.length})</option>
            {songLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name || "Untitled list"} ({l.songIds.length})
              </option>
            ))}
          </select>
          <div className="relative">
            <button
              className={`btn btn-icon ${menu === "lists" ? "!bg-accent-soft !text-accent-text" : ""}`}
              onClick={() => setMenu(menu === "lists" ? null : "lists")}
              title="Song lists"
              aria-label="Song lists"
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
          <button className="btn btn-primary" onClick={() => onEdit(undefined)}>
            <Plus size={15} strokeWidth={2.5} /> <span className="hidden xl:inline">New song</span>
            <span className="xl:hidden">New</span>
          </button>
        </div>

        <div className="relative">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            className="field pl-9"
            placeholder="Title, first line, lyrics or CCLI number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            aria-label="Search songs"
          />
        </div>

        {tags.length > 0 && (
          <div className="scroll-quiet -mx-1 mt-2.5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Filter by tag">
            {["", ...tags].map((t) => (
              <button
                key={t || "all"}
                role="radio"
                aria-checked={tag === t}
                onClick={() => setTag(t)}
                className={`h-7 shrink-0 rounded-full border px-3 text-xs transition-colors ${
                  tag === t ? "border-accent bg-accent-soft font-bold text-accent-text" : "border-line text-ink-2 hover:border-line-strong"
                }`}
              >
                {t || "All"}
              </button>
            ))}
          </div>
        )}
      </div>

      {source.length > 0 && (
        <div className="flex items-center gap-2 border-y border-line bg-surface-2/60 px-4 py-1.5 text-xs text-ink-3">
          <label className="flex items-center gap-1.5">
            Sort by
            <select
              className="rounded border-none bg-transparent py-0.5 font-bold text-ink-2 outline-none focus-visible:ring-2 focus-visible:ring-accent"
              value={sort}
              onChange={(e) => setSort(e.target.value as SongSort)}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <span className="ml-auto w-[5.5rem] text-right">Last sung</span>
        </div>
      )}

      <ul className="scroll-quiet min-h-0 flex-1 overflow-auto px-2 py-1.5">
        {visible.map((song) => (
          <li
            key={song.id}
            className="group relative flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-surface-2"
            onDoubleClick={() => add(song)}
            title="Double-click to add to the playlist"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate font-serif text-[15.5px] font-semibold text-ink">{song.title}</div>
              <div className="truncate text-[13px] text-ink-3">{song.author || firstLine(song)}</div>
            </div>
            <div
              className={`hidden shrink-0 gap-1 group-focus-within:flex group-hover:flex ${menu === song.id ? "!flex" : ""}`}
            >
              <button className="btn btn-ghost btn-icon" onClick={() => onEdit(song)} aria-label={`Edit ${song.title}`} title="Edit song">
                <Pencil size={15} />
              </button>
              <div className="relative">
                <button
                  className={`btn btn-ghost btn-icon ${menu === song.id ? "!bg-accent-soft !text-accent-text" : ""}`}
                  onClick={() => setMenu(menu === song.id ? null : song.id)}
                  aria-label={`Add ${song.title} to a list`}
                  title="Add to a song list"
                >
                  <ListPlus size={16} />
                </button>
                {menu === song.id && <SongListsPopup songId={song.id} onClose={() => setMenu(null)} />}
              </div>
              <button className="btn btn-icon" onClick={() => add(song)} aria-label={`Add ${song.title} to the playlist`} title="Add to playlist">
                <Plus size={16} strokeWidth={2.5} />
              </button>
            </div>
            <LastSung stats={stats.get(song.id)} />
            {justAdded === song.id && (
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">
                Added
              </span>
            )}
          </li>
        ))}

        {songs.length === 0 && (
          <EmptyState icon={<Music size={20} />} title="Your song library is empty">
            Add the songs your church sings. Paste the lyrics from CCLI SongSelect and mark the verses and chorus.
            <button className="btn btn-primary mt-4" onClick={() => onEdit(undefined)}>
              <Plus size={15} strokeWidth={2.5} /> Add your first song
            </button>
          </EmptyState>
        )}
        {list && source.length === 0 && songs.length > 0 && (
          <EmptyState icon={<ListPlus size={20} />} title={`${list.name || "This list"} is empty`}>
            Go to All songs and use the list button on a song to add it here.
          </EmptyState>
        )}
        {source.length > 0 && visible.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-ink-3">No songs match “{query}”.</li>
        )}
      </ul>
    </>
  );
}

/** "3 weeks ago", with every date in the tooltip. Songs sung in the last fortnight stand out. */
function LastSung({ stats }: { stats: SongStats | undefined }) {
  const ago = sungAgo(stats?.last);
  const recent = ago === "Today" || ago === "Yesterday" || ago.endsWith("days ago") || ago === "Last week";
  const tip = stats
    ? `Sung ${stats.count === 1 ? "once" : `${stats.count} times`}: ${stats.dates.slice(0, 8).map(formatDate).join(", ")}${
        stats.dates.length > 8 ? "…" : ""
      }`
    : "Not sung yet while presenting";
  return (
    <span
      className={`w-[5.5rem] shrink-0 text-right text-[12.5px] tabular-nums ${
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

  const addNew = () => {
    if (!name.trim()) return;
    toggle(create(name.trim()), songId);
    setName("");
  };

  return (
    <Popup onClose={onClose}>
      <div className="px-1.5 pt-0.5 pb-1.5 text-[13px] font-bold text-ink-2">Song lists</div>
      {songLists.length === 0 && <p className="px-1.5 pb-2 text-xs text-ink-3">No lists yet. Name one below, e.g. Christmas or Communion.</p>}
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
                <span className="truncate">{l.name || "Untitled list"}</span>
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
          placeholder="New list"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="New list name"
        />
        <button className="btn !h-8" disabled={!name.trim()}>
          Add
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

  return (
    <Popup onClose={onClose} className="w-72">
      {current && (
        <div className="mb-2 border-b border-line px-1.5 pb-3">
          <label className="mb-1 block text-[13px] font-bold text-ink-2" htmlFor="list-name">
            This list
          </label>
          <div className="flex gap-1.5">
            <input id="list-name" className="field !h-8 min-w-0 flex-1 !text-sm" value={current.name} onChange={(e) => rename(current.id, e.target.value)} />
            <ConfirmButton
              className="btn btn-ghost btn-icon !h-8 hover:!text-danger"
              confirmLabel="Delete?"
              title="Delete this list (the songs stay in the library)"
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
          New song list
        </label>
        <div className="flex gap-1.5">
          <input
            id="new-list"
            className="field !h-8 min-w-0 flex-1 !text-sm"
            placeholder="e.g. Christmas, Communion"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus={!current}
          />
          <button className="btn !h-8" disabled={!name.trim()}>
            Create
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-3">Add songs to a list with the list button on each song.</p>
      </form>
    </Popup>
  );
}
