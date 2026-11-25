import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CircleDashed,
  Copy,
  Film,
  GripVertical,
  Heading,
  Image,
  LayoutTemplate,
  ListMusic,
  Megaphone,
  Music,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Timer,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { ConfirmButton, EmptyState, Field, Popup, SECTION_CHIP, ThemeSelect } from "../components/ui";
import { searchSongs } from "../lib/library";
import { presenter } from "../lib/presenter";
import { effectiveSequence } from "../lib/songText";
import { datedName, toData } from "../lib/templates";
import { findTheme } from "../lib/themes";
import type { PlaceholderItem, PlaylistItem, SectionItem, Song } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import { KIND_NAMES, type EditableKind, type ItemEditRequest } from "./ItemEditor";
import { SequenceEditor } from "./SequenceEditor";
import { slideName } from "./SlideLibrary";

interface Props {
  songById: Map<string, Song>;
  /** Jump the presentation to the first slide of this item. */
  onShowItem: (itemId: string) => void;
  /** Open the slide editor for a new item of some kind, or for an existing item. */
  onEditItem: (request: ItemEditRequest) => void;
  /** Open the service templates dialog. */
  onTemplates: () => void;
}

const ADD_KINDS: EditableKind[] = ["text", "scripture", "announcements", "image", "video", "countdown"];

const KIND_ICON: Record<PlaylistItem["kind"], LucideIcon> = {
  song: Music,
  text: Type,
  scripture: BookOpen,
  image: Image,
  video: Film,
  countdown: Timer,
  announcements: Megaphone,
  blank: Square,
  section: Heading,
  placeholder: CircleDashed,
};

export function PlaylistPanel({ songById, onShowItem, onEditItem, onTemplates }: Props) {
  const state = useAppStore();
  const playlist = activePlaylist(state);
  const [openOptions, setOpenOptions] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [savedToLibrary, setSavedToLibrary] = useState<string | null>(null);

  const saveToLibrary = (item: PlaylistItem) => {
    const data = toData(item);
    state.saveLibrarySlide({ name: slideName(data), item: structuredClone(data) });
    setSavedToLibrary(item.id);
    setTimeout(() => setSavedToLibrary((id) => (id === item.id ? null : id)), 1500);
  };

  // Numbers count songs and slides, not headings or empty slots.
  let counter = 0;
  const currentItemId = useStore(presenter, (p) => p.slides[p.index]?.key.split(":")[0]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = playlist.items.map((i) => i.id);
    state.moveItem(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  const churchDefault = findTheme(state.church.defaultThemeId, state.themes).name;

  return (
    <section className="flex min-h-0 flex-col border-r border-line bg-bg">
      {/* Playlist name, picker and actions */}
      <div className="border-b border-line px-4 pt-4 pb-3">
        <div className="flex items-center gap-1">
          <input
            className="heading min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 -ml-1.5 text-ink outline-none hover:border-line focus:border-accent focus:bg-surface"
            value={playlist.name}
            onChange={(e) => state.renamePlaylist(playlist.id, e.target.value)}
            placeholder="Name this service"
            aria-label="Playlist name"
          />
          <button className="btn btn-ghost btn-icon" onClick={() => state.createPlaylist()} title="New empty playlist" aria-label="New empty playlist">
            <Plus size={17} />
          </button>
          <div className="relative">
            <button
              className={`btn btn-ghost btn-icon ${menu === "templates" ? "!bg-accent-soft !text-accent-text" : ""}`}
              onClick={() => setMenu(menu === "templates" ? null : "templates")}
              title="Service templates"
              aria-label="Service templates"
              aria-expanded={menu === "templates"}
            >
              <LayoutTemplate size={16} />
            </button>
            {menu === "templates" && (
              <Popup onClose={() => setMenu(null)} className="w-72">
                <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">New playlist from a template</div>
                {state.templates.length === 0 && <p className="px-1.5 pb-1 text-xs text-ink-3">No templates yet.</p>}
                {state.templates.map((t) => (
                  <button
                    key={t.id}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
                    onClick={() => {
                      state.createPlaylistFromTemplate(t.id, datedName(t.name));
                      setMenu(null);
                    }}
                  >
                    <LayoutTemplate size={14} className="shrink-0 text-ink-3" />
                    <span className="truncate">{t.name || "Untitled template"}</span>
                    <span className="ml-auto shrink-0 text-xs text-ink-3">{t.items.filter((i) => i.kind !== "section").length} parts</span>
                  </button>
                ))}
                <div className="mt-1.5 border-t border-line pt-1.5">
                  <button
                    className="w-full rounded-md px-1.5 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
                    onClick={() => {
                      setMenu(null);
                      onTemplates();
                    }}
                  >
                    Make or change templates…
                  </button>
                </div>
              </Popup>
            )}
          </div>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => state.duplicatePlaylist(playlist.id)}
            title="Duplicate playlist"
            aria-label="Duplicate playlist"
          >
            <Copy size={15} />
          </button>
          <ConfirmButton
            className="btn btn-ghost btn-icon"
            onConfirm={() => state.deletePlaylist(playlist.id)}
            confirmLabel="Delete?"
            title="Delete playlist"
          >
            <Trash2 size={15} />
          </ConfirmButton>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="relative">
            <ListMusic size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
            <select
              className="field pl-8"
              value={playlist.id}
              onChange={(e) => state.setActivePlaylist(e.target.value)}
              aria-label="Choose playlist"
            >
              {state.playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || "Untitled"} ({p.items.length})
                </option>
              ))}
            </select>
          </label>
          <ThemeSelect
            themes={state.themes}
            value={playlist.themeId}
            onChange={(themeId) => state.setPlaylistTheme(playlist.id, themeId)}
            inheritLabel={`Church default (${churchDefault})`}
            ariaLabel="Theme for this playlist"
          />
        </div>
      </div>

      {/* Items */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={playlist.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="scroll-quiet min-h-0 flex-1 space-y-1.5 overflow-auto px-3 py-3">
            {playlist.items.map((item) => {
              if (item.kind === "section")
                return (
                  <SortableRow key={item.id} id={item.id} current={false} plain>
                    <SectionRow item={item} />
                  </SortableRow>
                );
              if (item.kind === "placeholder")
                return (
                  <SortableRow key={item.id} id={item.id} current={false} dashed>
                    <SlotRow item={item} onEditItem={onEditItem} />
                  </SortableRow>
                );
              const n = counter++;
              const song = item.kind === "song" ? songById.get(item.songId) : undefined;
              const themeName = item.themeId ? findTheme(item.themeId, state.themes).name : undefined;
              const Icon = KIND_ICON[item.kind];
              const current = item.id === currentItemId;
              const optionsOpen = openOptions === item.id;
              const arrangement = item.kind === "song" ? item.arrangement : undefined;
              const sequence = song ? effectiveSequence(song, arrangement) : [];
              return (
                <SortableRow key={item.id} id={item.id} current={current}>
                  <span
                    className={`w-5 shrink-0 text-right font-serif text-[15px] tabular-nums ${current ? "font-semibold text-accent-text" : "text-ink-3"}`}
                    aria-hidden
                  >
                    {n + 1}
                  </span>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${current ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2"}`}
                    title={KIND_NAMES[item.kind]}
                  >
                    <Icon size={14} />
                  </span>

                  <button className="min-w-0 flex-1 py-0.5 text-left" onClick={() => onShowItem(item.id)} title="Show this on the screen">
                    <div className={`truncate ${item.kind === "song" ? "font-serif text-[15.5px] font-semibold" : "text-[14px]"} text-ink`}>
                      {describe(item, song)}
                    </div>
                    {item.kind === "song" && !song && <div className="text-xs text-danger">This song was deleted from the library</div>}
                    {(sequence.length > 0 || themeName) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {sequence.map((code, i) => (
                          <SeqChip key={i} code={code} song={song!} />
                        ))}
                        {arrangement && arrangement.length > 0 && <span className="text-[11px] text-ink-3">custom order</span>}
                        {themeName && <span className="ml-1 truncate text-xs text-ink-3">{themeName}</span>}
                      </div>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    {item.kind === "song" ? (
                      song && (
                        <button
                          className={`btn btn-ghost btn-icon ${optionsOpen ? "!bg-accent-soft !text-accent-text" : ""}`}
                          onClick={() => setOpenOptions(optionsOpen ? null : item.id)}
                          title="Order and theme for this service"
                          aria-label="Order and theme for this service"
                          aria-expanded={optionsOpen}
                        >
                          <SlidersHorizontal size={15} />
                        </button>
                      )
                    ) : item.kind !== "blank" ? (
                      <>
                        <button
                          className={`btn btn-ghost btn-icon ${savedToLibrary === item.id ? "!text-accent-text" : ""}`}
                          onClick={() => saveToLibrary(item)}
                          title={savedToLibrary === item.id ? "Saved to the slides library" : "Save a copy to the slides library"}
                          aria-label="Save a copy to the slides library"
                        >
                          {savedToLibrary === item.id ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}
                        </button>
                        <button className="btn btn-ghost btn-icon" onClick={() => onEditItem({ item })} title="Edit" aria-label="Edit">
                          <Pencil size={15} />
                        </button>
                      </>
                    ) : (
                      <ThemeSelect
                        className="field !h-8 !w-32 !text-xs"
                        themes={state.themes}
                        value={item.themeId}
                        onChange={(themeId) => state.updateItem({ ...item, themeId })}
                        inheritLabel="Playlist theme"
                        ariaLabel="Theme for this blank slide"
                      />
                    )}
                    <button
                      className="btn btn-ghost btn-icon hover:!text-danger"
                      onClick={() => state.removeItem(item.id)}
                      title="Remove from playlist"
                      aria-label="Remove from playlist"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {item.kind === "song" && song && optionsOpen && (
                    <div className="mt-2 mb-1 ml-[60px] w-full basis-full space-y-4 rounded-lg border border-line bg-surface-2 p-3" data-no-nav>
                      <SequenceEditor
                        sections={song.sections}
                        value={item.arrangement ?? []}
                        automatic={effectiveSequence(song)}
                        automaticLabel="Song's own order"
                        onChange={(seq) => state.setItemSequence(item.id, seq)}
                      />
                      <Field label="Theme for this song in this playlist">
                        <ThemeSelect
                          themes={state.themes}
                          value={item.themeId}
                          onChange={(themeId) => state.updateItem({ ...item, themeId })}
                          inheritLabel="Use the song's or playlist's theme"
                        />
                      </Field>
                    </div>
                  )}
                </SortableRow>
              );
            })}
            {playlist.items.length === 0 && (
              <li>
                <EmptyState icon={<ListMusic size={20} />} title="Nothing in this service yet">
                  Add songs from the list on the left, or add a reading, notice or countdown below.
                </EmptyState>
              </li>
            )}
          </ol>
        </SortableContext>
      </DndContext>

      {/* Add other slides */}
      <div className="border-t border-line bg-surface px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] font-bold text-ink-2">Add</span>
          {ADD_KINDS.map((kind) => {
            const Icon = KIND_ICON[kind];
            return (
              <button key={kind} className="btn" onClick={() => onEditItem({ kind })}>
                <Icon size={14} className="text-ink-3" /> {KIND_NAMES[kind]}
              </button>
            );
          })}
          <button className="btn" onClick={state.addBlank}>
            <Square size={14} className="text-ink-3" /> Blank
          </button>
          <button className="btn" onClick={() => state.addItem({ kind: "section", title: "" })} title="A heading in the service order, e.g. Sermon">
            <Heading size={14} className="text-ink-3" /> Section
          </button>
        </div>
      </div>
    </section>
  );
}

function SeqChip({ code, song }: { code: string; song: Song }) {
  const section = song.sections.find((s) => s.id === code);
  const cls = section ? SECTION_CHIP[section.type] : SECTION_CHIP.other;
  return (
    <span className={`rounded border px-1 text-[10.5px] leading-4 font-bold ${cls}`} title={section?.label}>
      {code}
    </span>
  );
}

/** A heading in the service order, typed in place. */
function SectionRow({ item }: { item: SectionItem }) {
  const updateItem = useAppStore((s) => s.updateItem);
  const removeItem = useAppStore((s) => s.removeItem);
  return (
    <>
      <input
        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-serif text-[16px] font-semibold text-accent-text outline-none placeholder:font-normal placeholder:text-ink-3 hover:border-line focus:border-accent focus:bg-surface"
        value={item.title}
        onChange={(e) => updateItem({ ...item, title: e.target.value })}
        placeholder="Section name, e.g. Sermon"
        aria-label="Section name"
        autoFocus={!item.title}
        data-no-nav
      />
      <button
        className="btn btn-ghost btn-icon opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:!text-danger"
        onClick={() => removeItem(item.id)}
        title="Remove section heading"
        aria-label="Remove section heading"
      >
        <X size={16} />
      </button>
    </>
  );
}

const SLOT_ACTION: Record<PlaceholderItem["accepts"], string> = {
  song: "Choose song",
  scripture: "Add reading",
  slide: "Choose slide",
};

/** An empty slot from a template, with a button to fill it. */
function SlotRow({ item, onEditItem }: { item: PlaceholderItem; onEditItem: (request: ItemEditRequest) => void }) {
  const removeItem = useAppStore((s) => s.removeItem);
  const fillSlot = useAppStore((s) => s.fillSlot);
  const [open, setOpen] = useState(false);
  const Icon = item.accepts === "song" ? Music : item.accepts === "scripture" ? BookOpen : Type;

  const act = () => {
    if (item.accepts === "scripture")
      onEditItem({ kind: "scripture", saveLabel: "Add to service", onSave: (data) => fillSlot(item.id, data) });
    else setOpen(!open);
  };

  return (
    <>
      <span className="w-5 shrink-0" aria-hidden />
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-line-strong text-ink-3">
        <Icon size={14} />
      </span>
      <div className="min-w-0 flex-1 truncate text-[14px] text-ink-2 italic">{item.label}</div>
      <div className="relative shrink-0">
        <button className="btn !h-8 !text-[13px]" onClick={act} aria-expanded={open}>
          {SLOT_ACTION[item.accepts]}
        </button>
        {open && item.accepts === "song" && <SongPicker onPick={(songId) => fillSlot(item.id, { kind: "song", songId })} onClose={() => setOpen(false)} />}
        {open && item.accepts === "slide" && (
          <SlidePicker
            slotId={item.id}
            onNew={(kind) => onEditItem({ kind, saveLabel: "Add to service", onSave: (data) => fillSlot(item.id, data) })}
            onClose={() => setOpen(false)}
          />
        )}
      </div>
      <button
        className="btn btn-ghost btn-icon opacity-60 group-hover:opacity-100 hover:!text-danger"
        onClick={() => removeItem(item.id)}
        title="Remove this slot"
        aria-label="Remove this slot"
      >
        <X size={16} />
      </button>
    </>
  );
}

/** Search all songs, or one song list, and pick one. */
function SongPicker({ onPick, onClose }: { onPick: (songId: string) => void; onClose: () => void }) {
  const songs = useAppStore((s) => s.songs);
  const songLists = useAppStore((s) => s.songLists);
  const [query, setQuery] = useState("");
  const [listId, setListId] = useState("");
  const list = songLists.find((l) => l.id === listId);
  const found = useMemo(
    () => searchSongs(list ? songs.filter((s) => list.songIds.includes(s.id)) : songs, query).slice(0, 40),
    [songs, list, query],
  );
  return (
    <Popup onClose={onClose} className="w-80">
      <div className="flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
          <input className="field !h-8 pl-8 !text-sm" placeholder="Find a song" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        </div>
        {songLists.length > 0 && (
          <select className="field !h-8 !w-28 !text-sm" value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Song list">
            <option value="">All songs</option>
            {songLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name || "Untitled list"}
              </option>
            ))}
          </select>
        )}
      </div>
      <ul className="mt-1.5 max-h-64 overflow-auto">
        {found.map((song) => (
          <li key={song.id}>
            <button
              className="w-full truncate rounded-md px-2 py-1.5 text-left font-serif text-[15px] font-semibold text-ink hover:bg-surface-2"
              onClick={() => {
                onPick(song.id);
                onClose();
              }}
            >
              {song.title}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="px-2 py-3 text-center text-sm text-ink-3">{songs.length === 0 ? "Your song library is empty." : "No songs match."}</li>}
      </ul>
      <p className="mt-1 border-t border-line px-1 pt-1.5 text-xs text-ink-3">The + button on a song in the library also fills the first empty song slot.</p>
    </Popup>
  );
}

/** Pick a slide from the library, or make a new one, for a slot. */
function SlidePicker({ slotId, onNew, onClose }: { slotId: string; onNew: (kind: EditableKind) => void; onClose: () => void }) {
  const slides = useAppStore((s) => s.slideLibrary);
  const use = useAppStore((s) => s.useLibrarySlide);
  return (
    <Popup onClose={onClose} className="w-72">
      <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">From the slides library</div>
      <ul className="max-h-56 overflow-auto">
        {slides.map((s) => {
          const Icon = KIND_ICON[s.item.kind];
          return (
            <li key={s.id}>
              <button
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
                onClick={() => {
                  use(s.id, slotId);
                  onClose();
                }}
              >
                <Icon size={14} className="shrink-0 text-ink-3" />
                <span className="truncate">{s.name}</span>
              </button>
            </li>
          );
        })}
        {slides.length === 0 && <li className="px-1.5 pb-1 text-xs text-ink-3">Nothing saved yet. Slides you save to the library show here.</li>}
      </ul>
      <div className="mt-1.5 border-t border-line pt-1.5">
        <div className="px-1.5 pb-1 text-[13px] font-bold text-ink-2">Or make a new one</div>
        <div className="flex flex-wrap gap-1 px-1">
          {ADD_KINDS.map((kind) => {
            const Icon = KIND_ICON[kind];
            return (
              <button
                key={kind}
                className="btn !h-7 !px-2 !text-xs"
                onClick={() => {
                  onClose();
                  onNew(kind);
                }}
              >
                <Icon size={12} className="text-ink-3" /> {KIND_NAMES[kind]}
              </button>
            );
          })}
        </div>
      </div>
    </Popup>
  );
}

function SortableRow({
  id,
  current,
  children,
  plain,
  dashed,
}: {
  id: string;
  current: boolean;
  children: ReactNode;
  /** Section headings: no box. */
  plain?: boolean;
  /** Empty slots: dashed box. */
  dashed?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group relative flex flex-wrap items-center gap-2 rounded-lg border py-1.5 pr-1.5 pl-0.5 transition-colors ${
        plain
          ? "mt-3 border-transparent first:mt-0"
          : dashed
            ? "border-dashed border-line-strong bg-transparent"
            : current
              ? "border-accent/50 bg-accent-soft"
              : "border-line bg-surface hover:border-line-strong"
      } ${isDragging ? "z-10 bg-surface shadow-pop" : ""}`}
      aria-current={current ? "step" : undefined}
    >
      <span
        className="flex h-7 w-4 cursor-grab items-center justify-center text-ink-3 opacity-50 group-hover:opacity-100 active:cursor-grabbing"
        title="Drag to reorder"
        data-no-nav
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </span>
      {children}
    </li>
  );
}

/** Short name for a playlist item, as shown in the service order and on the stage. */
export function describe(item: PlaylistItem, song: Song | undefined): string {
  switch (item.kind) {
    case "song":
      return song?.title ?? "Deleted song";
    case "text":
      return item.title || item.body.split("\n")[0] || "Text";
    case "scripture":
      return [item.reference || "Scripture", item.version].filter(Boolean).join(" ");
    case "image":
      return item.caption || item.name || "Image";
    case "video":
      return item.name || "Video";
    case "countdown":
      return `${item.title || "Countdown"}, ${
        item.countdown.mode === "duration"
          ? item.countdown.seconds < 60
            ? `${item.countdown.seconds} sec`
            : `${Math.round(item.countdown.seconds / 60)} min`
          : `until ${item.countdown.until}`
      }`;
    case "announcements":
      return `${item.heading || "Announcements"}, ${item.entries.length} ${item.entries.length === 1 ? "notice" : "notices"}`;
    case "blank":
      return "Blank slide";
    case "section":
      return item.title || "Section";
    case "placeholder":
      return item.label || "Empty slot";
  }
}
