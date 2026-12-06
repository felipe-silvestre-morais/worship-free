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
  Contact,
  Copy,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  HandCoins,
  Heading,
  GalleryHorizontal,
  Hourglass,
  Image,
  LayoutDashboard,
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
  Droplets,
  Wine,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { AlertDialog, ConfirmButton, EmptyState, Field, Popup, SECTION_CHIP, ThemeSelect } from "../components/ui";
import { searchSongs } from "../lib/library";
import { presenter } from "../lib/presenter";
import { effectiveSequence } from "../lib/songText";
import { datedName, toData } from "../lib/templates";
import { findTheme, themeName as nameOfTheme } from "../lib/themes";
import { t, tk, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";
import type { ItemData, PlaceholderItem, PlaylistItem, SectionItem, Song } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import { kindName, type EditableKind, type ItemEditRequest } from "./ItemEditor";
import { automaticName, describe } from "./describeItem";
import { ExportMenu } from "./ExportMenu";
import { SequenceEditor } from "./SequenceEditor";
import { slideName } from "./SlideLibrary";

interface Props {
  songById: Map<string, Song>;
  /** Jump the presentation to the first slide of this item. */
  onShowItem: (itemId: string) => void;
  /** Open the slide editor for a new item of some kind, or for an existing item. */
  onEditItem: (request: ItemEditRequest) => void;
  /** Open the song editor for a song. */
  onEditSong: (song: Song) => void;
  /** Open the service templates dialog. */
  onTemplates: () => void;
}

const ADD_KINDS: EditableKind[] = ["text", "scripture", "announcements", "image", "video", "countdown", "servicestart", "spotlight", "offering", "communion", "baptism", "contact"];

const KIND_ICON: Record<PlaylistItem["kind"], LucideIcon> = {
  song: Music,
  text: LayoutDashboard,
  scripture: BookOpen,
  image: Image,
  video: Film,
  countdown: Timer,
  announcements: Megaphone,
  servicestart: Hourglass,
  spotlight: GalleryHorizontal,
  offering: HandCoins,
  contact: Contact,
  communion: Wine,
  baptism: Droplets,
  blank: Square,
  section: Heading,
  placeholder: CircleDashed,
};

export function PlaylistPanel({ songById, onShowItem, onEditItem, onEditSong, onTemplates }: Props) {
  const state = useAppStore();
  const playlist = activePlaylist(state);
  const [openOptions, setOpenOptions] = useState<string | null>(null);
  /** The item whose name is being typed in place. */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [savedToLibrary, setSavedToLibrary] = useState<string | null>(null);
  const t = useT();

  /** A slide just edited that came from the library: waiting for "update the library too?". */
  const [libraryPrompt, setLibraryPrompt] = useState<{ slideId: string; data: ItemData } | null>(null);
  const inLibrary = (item: PlaylistItem) => !!item.libraryId && state.slideLibrary.some((x) => x.id === item.libraryId);

  /** The bookmark: save the slide to the library, or (if it is already there) update that copy. */
  const saveToLibrary = (item: PlaylistItem) => {
    const data = structuredClone(toData(item));
    const linked = inLibrary(item) ? item.libraryId : undefined;
    const slideId = state.saveLibrarySlide({ id: linked, name: slideName(data), item: data });
    if (!linked) state.linkItemToLibrary(item.id, slideId);
    setSavedToLibrary(item.id);
    setTimeout(() => setSavedToLibrary((id) => (id === item.id ? null : id)), 1500);
  };

  /** Edit a slide. If it is linked to the library, ask afterwards whether the library should follow. */
  const editSlide = (item: PlaylistItem) => {
    const slideId = inLibrary(item) ? item.libraryId : undefined;
    if (!slideId) return onEditItem({ item });
    onEditItem({
      item,
      onSave: (data) => {
        state.updateItem({ ...data, id: item.id, hidden: item.hidden, libraryId: slideId } as PlaylistItem);
        setLibraryPrompt({ slideId, data });
      },
    });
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

  const churchDefault = nameOfTheme(findTheme(state.church.defaultThemeId, state.themes));

  return (
    <section className="flex min-h-0 flex-col border-r border-line bg-bg" data-tour="playlist">
      {/* Playlist name, picker and actions */}
      <div className="border-b border-line px-4 pt-4 pb-3" data-tour="playlist-head">
        <div className="flex items-center gap-1">
          <input
            className="heading min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 -ml-1.5 text-ink outline-none hover:border-line focus:border-accent focus:bg-surface"
            value={playlist.name}
            onChange={(e) => state.renamePlaylist(playlist.id, e.target.value)}
            placeholder={t("playlist.namePlaceholder")}
            aria-label={t("playlist.name")}
          />
          <button className="btn btn-ghost btn-icon" onClick={() => state.createPlaylist(t("playlist.newName"))} title={t("playlist.newEmpty")} aria-label={t("playlist.newEmpty")}>
            <Plus size={17} />
          </button>
          <div className="relative" data-tour="templates">
            <button
              className={`btn btn-ghost btn-icon ${menu === "templates" ? "!bg-accent-soft !text-accent-text" : ""}`}
              onClick={() => setMenu(menu === "templates" ? null : "templates")}
              title={t("templates.title")}
              aria-label={t("templates.title")}
              aria-expanded={menu === "templates"}
            >
              <LayoutTemplate size={16} />
            </button>
            {menu === "templates" && (
              <Popup onClose={() => setMenu(null)} className="w-72">
                <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">{t("templates.newFrom")}</div>
                {state.templates.length === 0 && <p className="px-1.5 pb-1 text-xs text-ink-3">{t("templates.none")}</p>}
                {state.templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm text-ink hover:bg-surface-2"
                    onClick={() => {
                      state.createPlaylistFromTemplate(tpl.id, datedName(tpl.name));
                      setMenu(null);
                    }}
                  >
                    <LayoutTemplate size={14} className="shrink-0 text-ink-3" />
                    <span className="truncate">{tpl.name || t("templates.untitled")}</span>
                    <span className="ml-auto shrink-0 text-xs text-ink-3">{t("count.part", { count: tpl.items.filter((i) => i.kind !== "section").length })}</span>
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
                    {t("templates.manage")}
                  </button>
                </div>
              </Popup>
            )}
          </div>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => state.duplicatePlaylist(playlist.id)}
            title={t("playlist.duplicate")}
            aria-label={t("playlist.duplicate")}
          >
            <Copy size={15} />
          </button>
          <ExportMenu playlist={playlist} />
          <ConfirmButton
            className="btn btn-ghost btn-icon"
            onConfirm={() => state.deletePlaylist(playlist.id)}
            heading={t("confirm.deleteNamed", { name: playlist.name || t("common.untitled") })}
            message={t("confirm.playlistText")}
            title={t("playlist.delete")}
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
              aria-label={t("playlist.choose")}
            >
              {state.playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || t("common.untitled")} ({p.items.length})
                </option>
              ))}
            </select>
          </label>
          <div data-tour="playlist-theme">
          <ThemeSelect
            themes={state.themes}
            value={playlist.themeId}
            onChange={(themeId) => state.setPlaylistTheme(playlist.id, themeId)}
            inheritLabel={t("playlist.churchDefault", { theme: churchDefault })}
            ariaLabel={t("playlist.theme")}
          />
          </div>
        </div>
      </div>

      {/* Items */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={playlist.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="scroll-quiet min-h-0 flex-1 space-y-1.5 overflow-auto px-3 py-3" data-tour="playlist-list">
            {playlist.items.map((item) => {
              if (item.kind === "section")
                return (
                  <SortableRow key={item.id} id={item.id} current={false} plain>
                    <SectionRow item={item} onEditItem={onEditItem} />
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
              const themeName = item.themeId ? nameOfTheme(findTheme(item.themeId, state.themes)) : undefined;
              const Icon = KIND_ICON[item.kind];
              const current = item.id === currentItemId;
              const optionsOpen = openOptions === item.id;
              const arrangement = item.kind === "song" ? item.arrangement : undefined;
              const sequence = song ? effectiveSequence(song, arrangement) : [];
              return (
                <SortableRow key={item.id} id={item.id} current={current} dimmed={item.hidden}>
                  <span
                    className={`w-5 shrink-0 text-right font-serif text-[15px] tabular-nums ${current ? "font-semibold text-accent-text" : "text-ink-3"}`}
                    aria-hidden
                  >
                    {n + 1}
                  </span>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${current ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2"}`}
                    title={kindName(item.kind)}
                  >
                    <Icon size={14} />
                  </span>

                  {renaming === item.id && item.kind !== "song" ? (
                    <RenameField
                      value={item.orderName ?? ""}
                      placeholder={automaticName(item, undefined)}
                      onDone={(orderName) => {
                        setRenaming(null);
                        if (orderName !== undefined) state.updateItem({ ...item, orderName: orderName.trim() || undefined });
                      }}
                    />
                  ) : (
                  <button
                    className="min-w-0 flex-1 py-0.5 text-left"
                    onClick={() => onShowItem(item.id)}
                    onDoubleClick={song ? () => onEditSong(song) : item.kind === "song" ? undefined : () => setRenaming(item.id)}
                    title={
                      item.kind === "song"
                        ? song
                          ? `${t("playlist.showOnScreen")} · ${t("playlist.doubleClickEdit")}`
                          : t("playlist.showOnScreen")
                        : `${t("playlist.showOnScreen")} · ${t("playlist.doubleClickRename")}`
                    }
                  >
                    <div className={`truncate ${item.kind === "song" ? "font-serif text-[15.5px] font-semibold" : "text-[14px]"} text-ink ${item.hidden ? "line-through decoration-ink-3" : ""}`}>
                      {describe(item, song)}
                    </div>
                    {item.hidden && <div className="text-xs font-semibold text-ink-3">{t("playlist.hiddenNote")}</div>}
                    {item.kind === "song" && !song && <div className="text-xs text-danger">{t("playlist.songDeleted")}</div>}
                    {(sequence.length > 0 || themeName) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {sequence.map((code, i) => (
                          <SeqChip key={i} code={code} song={song!} />
                        ))}
                        {arrangement && arrangement.length > 0 && <span className="text-[11px] text-ink-3">{t("playlist.customOrder")}</span>}
                        {themeName && <span className="ml-1 truncate text-xs text-ink-3">{themeName}</span>}
                      </div>
                    )}
                  </button>
                  )}

                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    {item.kind === "song" ? (
                      song && (
                        <>
                          <button
                            className="btn btn-ghost btn-icon"
                            onClick={() => onEditSong(song)}
                            title={t("playlist.editSong")}
                            aria-label={t("library.editNamed", { title: song.title })}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className={`btn btn-ghost btn-icon ${optionsOpen ? "!bg-accent-soft !text-accent-text" : ""}`}
                            onClick={() => setOpenOptions(optionsOpen ? null : item.id)}
                            title={t("playlist.songOptions")}
                            aria-label={t("playlist.songOptions")}
                            aria-expanded={optionsOpen}
                          >
                            <SlidersHorizontal size={15} />
                          </button>
                        </>
                      )
                    ) : item.kind !== "blank" ? (
                      <>
                        <button
                          className={`btn btn-ghost btn-icon ${savedToLibrary === item.id || inLibrary(item) ? "!text-accent-text" : ""}`}
                          onClick={() => saveToLibrary(item)}
                          title={
                            savedToLibrary === item.id
                              ? t("playlist.savedToLibrary")
                              : inLibrary(item)
                                ? t("playlist.linkedToLibrary")
                                : t("playlist.saveToLibrary")
                          }
                          aria-label={t("playlist.saveToLibrary")}
                        >
                          {savedToLibrary === item.id || inLibrary(item) ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}
                        </button>
                        <button className="btn btn-ghost btn-icon" onClick={() => editSlide(item)} title={t("common.edit")} aria-label={t("common.edit")}>
                          <Pencil size={15} />
                        </button>
                      </>
                    ) : (
                      <ThemeSelect
                        className="field !h-8 !w-32 !text-xs"
                        themes={state.themes}
                        value={item.themeId}
                        onChange={(themeId) => state.updateItem({ ...item, themeId })}
                        inheritLabel={t("playlist.playlistTheme")}
                        ariaLabel={t("playlist.blankTheme")}
                      />
                    )}
                    <button
                      className="btn btn-ghost btn-icon"
                      onClick={() => state.duplicateItem(item.id)}
                      title={t("playlist.duplicateSlide")}
                      aria-label={t("playlist.duplicateSlide")}
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      className={`btn btn-ghost btn-icon ${item.hidden ? "!text-accent-text" : ""}`}
                      onClick={() => state.updateItem({ ...item, hidden: item.hidden ? undefined : true })}
                      title={item.hidden ? t("playlist.show") : t("playlist.hide")}
                      aria-label={item.hidden ? t("playlist.show") : t("playlist.hide")}
                      aria-pressed={!!item.hidden}
                    >
                      {item.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button
                      className="btn btn-ghost btn-icon hover:!text-danger"
                      onClick={() => state.removeItem(item.id)}
                      title={t("playlist.remove")}
                      aria-label={t("playlist.remove")}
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
                        automaticLabel={t("playlist.songsOwnOrder")}
                        onChange={(seq) => state.setItemSequence(item.id, seq)}
                      />
                      <Field label={t("playlist.songTheme")}>
                        <ThemeSelect
                          themes={state.themes}
                          value={item.themeId}
                          onChange={(themeId) => state.updateItem({ ...item, themeId })}
                          inheritLabel={t("playlist.songThemeInherit")}
                        />
                      </Field>
                    </div>
                  )}
                </SortableRow>
              );
            })}
            {playlist.items.length === 0 && (
              <li>
                <EmptyState icon={<ListMusic size={20} />} title={t("playlist.emptyTitle")}>
                  {t("playlist.emptyText")}
                </EmptyState>
              </li>
            )}
          </ol>
        </SortableContext>
      </DndContext>

      {/* Add other slides: one button, so the list can grow without crowding the panel */}
      <div className="border-t border-line bg-surface px-3 py-2.5" data-tour="add-slides">
        <div className="relative">
          <button
            className={`btn w-full justify-center ${addOpen ? "!bg-accent-soft !text-accent-text" : ""}`}
            onClick={() => setAddOpen(!addOpen)}
            aria-haspopup="menu"
            aria-expanded={addOpen}
          >
            <Plus size={15} strokeWidth={2.5} /> {t("common.add")}
          </button>
          {addOpen && (
            <Popup onClose={() => setAddOpen(false)} align="left" className="w-[min(24rem,calc(100vw-1rem))]">
              <div className="grid max-h-[70vh] grid-cols-2 gap-1 overflow-auto p-0.5" role="menu">
                {ADD_KINDS.map((kind) => {
                  const Icon = KIND_ICON[kind];
                  return (
                    <button
                      key={kind}
                      role="menuitem"
                      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-2"
                      onClick={() => {
                        setAddOpen(false);
                        onEditItem({ kind });
                      }}
                    >
                      <Icon size={15} className="shrink-0 text-ink-3" /> <span className="truncate">{kindName(kind)}</span>
                    </button>
                  );
                })}
                <button
                  role="menuitem"
                  className="flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-2"
                  onClick={() => {
                    setAddOpen(false);
                    state.addBlank();
                  }}
                >
                  <Square size={15} className="shrink-0 text-ink-3" /> <span className="truncate">{t("kind.blank")}</span>
                </button>
                <button
                  role="menuitem"
                  className="flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-2"
                  title={t("playlist.sectionTitle")}
                  onClick={() => {
                    setAddOpen(false);
                    state.addItem({ kind: "section", title: "" });
                  }}
                >
                  <Heading size={15} className="shrink-0 text-ink-3" /> <span className="truncate">{t("kind.section")}</span>
                </button>
              </div>
            </Popup>
          )}
        </div>
      </div>
      {libraryPrompt && (
        <AlertDialog
          tone="accent"
          icon={<BookmarkCheck size={20} />}
          title={t("sync.libraryTitle")}
          confirmLabel={t("sync.libraryYes")}
          cancelLabel={t("sync.libraryNo")}
          onCancel={() => setLibraryPrompt(null)}
          onConfirm={() => {
            const { slideId, data } = libraryPrompt;
            state.saveLibrarySlide({ id: slideId, name: slideName(data), item: structuredClone(data) });
            setLibraryPrompt(null);
          }}
        >
          <p>{t("sync.libraryText")}</p>
        </AlertDialog>
      )}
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

/** Type a name for a slide in place. Enter or leaving the field keeps it, Escape doesn't; empty goes back to the automatic name. */
function RenameField({ value, placeholder, onDone }: { value: string; placeholder: string; onDone: (name: string | undefined) => void }) {
  const [text, setText] = useState(value);
  const done = useRef(false);
  const finish = (name: string | undefined) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  const t = useT();
  return (
    <input
      className="field !h-8 min-w-0 flex-1 !text-[14px]"
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(text);
        else if (e.key === "Escape") finish(undefined);
      }}
      onBlur={() => finish(text)}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={t("canvas.nameInOrder")}
      title={t("playlist.renameHint")}
      autoFocus
      onFocus={(e) => e.target.select()}
      data-no-nav
    />
  );
}

/** A heading in the service order, typed in place. */
function SectionRow({ item, onEditItem }: { item: SectionItem; onEditItem: (request: ItemEditRequest) => void }) {
  const updateItem = useAppStore((s) => s.updateItem);
  const removeItem = useAppStore((s) => s.removeItem);
  const addItemAfter = useAppStore((s) => s.addItemAfter);
  const [open, setOpen] = useState(false);
  const t = useT();
  return (
    <>
      <input
        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 font-serif text-[16px] font-semibold text-accent-text outline-none placeholder:font-normal placeholder:text-ink-3 hover:border-line focus:border-accent focus:bg-surface"
        value={item.title}
        onChange={(e) => updateItem({ ...item, title: e.target.value })}
        placeholder={t("playlist.sectionPlaceholder")}
        aria-label={t("playlist.sectionName")}
        autoFocus={!item.title}
        data-no-nav
      />
      <div className="relative shrink-0">
        <button
          className="btn btn-ghost btn-icon opacity-60 group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={() => setOpen(!open)}
          title={t("playlist.addUnderSection")}
          aria-label={t("playlist.addUnderSection")}
          aria-expanded={open}
        >
          <Plus size={16} />
        </button>
        {open && (
          <Popup onClose={() => setOpen(false)} className="w-64">
            <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">{t("playlist.addUnderSection")}</div>
            <div className="flex flex-wrap gap-1 px-1 pb-1">
              {ADD_KINDS.map((kind) => {
                const Icon = KIND_ICON[kind];
                return (
                  <button
                    key={kind}
                    className="btn !h-7 !px-2 !text-xs"
                    onClick={() => {
                      setOpen(false);
                      onEditItem({ kind, saveLabel: t("editor.addToPlaylist"), onSave: (data) => addItemAfter(item.id, data) });
                    }}
                  >
                    <Icon size={12} className="text-ink-3" /> {kindName(kind)}
                  </button>
                );
              })}
              <button className="btn !h-7 !px-2 !text-xs" onClick={() => { setOpen(false); addItemAfter(item.id, { kind: "blank" }); }}>
                <Square size={12} className="text-ink-3" /> {t("kind.blank")}
              </button>
            </div>
          </Popup>
        )}
      </div>
      <button
        className="btn btn-ghost btn-icon opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:!text-danger"
        onClick={() => removeItem(item.id)}
        title={t("playlist.removeSection")}
        aria-label={t("playlist.removeSection")}
      >
        <X size={16} />
      </button>
    </>
  );
}

const SLOT_ACTION: Record<PlaceholderItem["accepts"], MessageKey> = {
  song: "slot.chooseSong",
  scripture: "slot.addReading",
  slide: "slot.chooseSlide",
};

/** An empty slot from a template, with a button to fill it. */
function SlotRow({ item, onEditItem }: { item: PlaceholderItem; onEditItem: (request: ItemEditRequest) => void }) {
  const removeItem = useAppStore((s) => s.removeItem);
  const fillSlot = useAppStore((s) => s.fillSlot);
  const [open, setOpen] = useState(false);
  useT();
  const Icon = item.accepts === "song" ? Music : item.accepts === "scripture" ? BookOpen : Type;

  const act = () => {
    if (item.accepts === "scripture")
      onEditItem({ kind: "scripture", saveLabel: t("slot.addToService"), onSave: (data) => fillSlot(item.id, data) });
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
          {tk(SLOT_ACTION[item.accepts])}
        </button>
        {open && item.accepts === "song" && <SongPicker onPick={(songId) => fillSlot(item.id, { kind: "song", songId })} onClose={() => setOpen(false)} />}
        {open && item.accepts === "slide" && (
          <SlidePicker
            slotId={item.id}
            onNew={(kind) => onEditItem({ kind, saveLabel: t("slot.addToService"), onSave: (data) => fillSlot(item.id, data) })}
            onClose={() => setOpen(false)}
          />
        )}
      </div>
      <button
        className="btn btn-ghost btn-icon opacity-60 group-hover:opacity-100 hover:!text-danger"
        onClick={() => removeItem(item.id)}
        title={t("slot.remove")}
        aria-label={t("slot.remove")}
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
  const t = useT();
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
          <input className="field !h-8 pl-8 !text-sm" placeholder={t("slot.findSong")} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        </div>
        {songLists.length > 0 && (
          <select className="field !h-8 !w-28 !text-sm" value={listId} onChange={(e) => setListId(e.target.value)} aria-label={t("slot.songList")}>
            <option value="">{t("slot.allSongs")}</option>
            {songLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name || t("lists.untitled")}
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
        {found.length === 0 && <li className="px-2 py-3 text-center text-sm text-ink-3">{songs.length === 0 ? t("slot.libraryEmpty") : t("slot.noMatch")}</li>}
      </ul>
      <p className="mt-1 border-t border-line px-1 pt-1.5 text-xs text-ink-3">{t("slot.plusHint")}</p>
    </Popup>
  );
}

/** Pick a slide from the library, or make a new one, for a slot. */
function SlidePicker({ slotId, onNew, onClose }: { slotId: string; onNew: (kind: EditableKind) => void; onClose: () => void }) {
  const slides = useAppStore((s) => s.slideLibrary);
  const use = useAppStore((s) => s.useLibrarySlide);
  const t = useT();
  return (
    <Popup onClose={onClose} className="w-72">
      <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">{t("slot.fromLibrary")}</div>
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
        {slides.length === 0 && <li className="px-1.5 pb-1 text-xs text-ink-3">{t("slot.nothingSaved")}</li>}
      </ul>
      <div className="mt-1.5 border-t border-line pt-1.5">
        <div className="px-1.5 pb-1 text-[13px] font-bold text-ink-2">{t("slot.orNew")}</div>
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
                <Icon size={12} className="text-ink-3" /> {kindName(kind)}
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
  dimmed,
}: {
  id: string;
  current: boolean;
  children: ReactNode;
  /** Section headings: no box. */
  plain?: boolean;
  /** Empty slots: dashed box. */
  dashed?: boolean;
  /** Hidden from the presentation. */
  dimmed?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const t = useT();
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
      } ${dimmed ? "opacity-60" : ""} ${isDragging ? "z-10 bg-surface shadow-pop" : ""}`}
      aria-current={current ? "step" : undefined}
    >
      <span
        className="flex h-7 w-4 cursor-grab items-center justify-center text-ink-3 opacity-50 group-hover:opacity-100 active:cursor-grabbing"
        title={t("playlist.drag")}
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

// Other files take this from here; it lives in describeItem.ts so the service plan can use it too.
export { describe };
