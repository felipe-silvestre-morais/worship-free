import { BookmarkCheck, BookOpen, Contact, Droplets, Wine, Film, GalleryHorizontal, HandCoins, Hourglass, Image, LayoutDashboard, LayoutTemplate, Megaphone, Pencil, Plus, Timer, Trash2, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { SlideView } from "../components/SlideView";
import { AlertDialog, ConfirmButton, EmptyState, Popup } from "../components/ui";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import type { ItemData, LibrarySlide, PlaylistItem } from "../lib/types";
import { activePlaylist, playlistsLinkedTo, useAppStore } from "./appStore";
import { kindName, type EditableKind, type ItemEditRequest } from "./ItemEditor";
import { useSlideLook } from "./useSlideLook";
import { t } from "../i18n/core";
import { useT } from "../i18n/react";

const LIBRARY_KINDS = [
  { kind: "text", icon: LayoutDashboard, hint: "slides.hintText" },
  { kind: "announcements", icon: Megaphone, hint: "slides.hintAnnouncements" },
  { kind: "scripture", icon: BookOpen, hint: "slides.hintScripture" },
  { kind: "image", icon: Image, hint: "slides.hintImage" },
  { kind: "video", icon: Film, hint: "slides.hintVideo" },
  { kind: "countdown", icon: Timer, hint: "slides.hintCountdown" },
  { kind: "servicestart", icon: Hourglass, hint: "slides.hintServiceStart" },
  { kind: "spotlight", icon: GalleryHorizontal, hint: "slides.hintSpotlight" },
  { kind: "offering", icon: HandCoins, hint: "slides.hintOffering" },
  { kind: "communion", icon: Wine, hint: "slides.hintCommunion" },
  { kind: "baptism", icon: Droplets, hint: "slides.hintBaptism" },
  { kind: "contact", icon: Contact, hint: "slides.hintContact" },
] as const satisfies { kind: EditableKind; icon: LucideIcon; hint: string }[];

/** A sensible name for a slide saved to the library. */
export function slideName(item: ItemData): string {
  switch (item.kind) {
    case "text":
      return item.title || item.body.split("\n").find((l) => l.trim()) || t("kind.text");
    case "scripture":
      return item.reference || t("template.reading");
    case "announcements":
      return item.heading || t("kind.announcements");
    case "image":
      return item.caption || item.name || t("canvas.picture");
    case "video":
      return item.name || t("kind.video");
    case "countdown":
      return item.title || t("kind.countdown");
    case "servicestart":
      return item.title || t("kind.servicestart");
    case "spotlight":
      return item.title || t("kind.spotlight");
    case "communion":
    case "baptism":
      return item.title || kindName(item.kind);
    default:
      return kindName(item.kind);
  }
}

/** The slides library: slides made once (welcome, offering, notices…) and added to any service. */
export function SlideLibrary({ onEditItem }: { onEditItem: (request: ItemEditRequest) => void }) {
  const slides = useAppStore((s) => s.slideLibrary);
  const save = useAppStore((s) => s.saveLibrarySlide);
  const remove = useAppStore((s) => s.deleteLibrarySlide);
  const use = useAppStore((s) => s.useLibrarySlide);
  const apply = useAppStore((s) => s.applyLibrarySlide);
  const [choosing, setChoosing] = useState(false);
  /** A library slide just edited that playlists also use: waiting for "override them?". */
  const [applyTo, setApplyTo] = useState<{ slideId: string; names: string[] } | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const t = useT();

  const create = (kind: EditableKind) => {
    setChoosing(false);
    onEditItem({
      kind,
      saveLabel: t("slides.saveToLibrary"),
      onSave: (item) => save({ name: slideName(item), item }),
    });
  };

  const edit = (slide: LibrarySlide) =>
    onEditItem({
      item: { ...slide.item, id: slide.id } as PlaylistItem,
      saveLabel: t("slides.saveToLibrary"),
      onSave: (item) => {
        save({ id: slide.id, name: slideName(item), item });
        const used = playlistsLinkedTo(useAppStore.getState().playlists, slide.id);
        if (used.length > 0) setApplyTo({ slideId: slide.id, names: used.map((u) => u.playlist.name || t("common.untitled")) });
      },
    });

  const add = (slide: LibrarySlide) => {
    use(slide.id);
    setJustAdded(slide.id);
    setTimeout(() => setJustAdded((id) => (id === slide.id ? null : id)), 1200);
  };

  return (
    <>
      <div className="flex items-center gap-2 px-4 pt-3 pb-3">
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-3">{t("slides.intro")}</p>
        <div className="relative">
          <button className="btn btn-primary" onClick={() => setChoosing(!choosing)} aria-expanded={choosing}>
            <Plus size={15} strokeWidth={2.5} /> {t("slides.new")}
          </button>
          {choosing && (
            <Popup onClose={() => setChoosing(false)} className="w-72">
              <div className="px-1.5 pt-0.5 pb-1.5 text-[13px] font-bold text-ink-2">{t("slides.whatKind")}</div>
              {LIBRARY_KINDS.map(({ kind, icon: Icon, hint }) => (
                <button
                  key={kind}
                  className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-surface-2"
                  onClick={() => create(kind)}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-ink-2">
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-ink">{kindName(kind)}</span>
                    <span className="block truncate text-xs text-ink-3">{t(hint)}</span>
                  </span>
                </button>
              ))}
            </Popup>
          )}
        </div>
      </div>

      <ul className="scroll-quiet grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3 overflow-auto px-4 pb-4">
        {slides.map((slide) => (
          <li key={slide.id} className="group relative">
            <button
              className="block w-full text-left"
              onClick={() => add(slide)}
              title={t("slides.addToPlaylist")}
            >
              <Thumbnail item={slide.item} />
              <div className="mt-1.5 truncate text-[13.5px] font-bold text-ink">{slide.name}</div>
              <div className="text-xs text-ink-3">{kindName(slide.item.kind)}</div>
            </button>
            <div className="absolute top-1.5 right-1.5 hidden gap-1 group-focus-within:flex group-hover:flex">
              <button className="btn btn-icon !h-7 !w-7 shadow-pop" onClick={() => edit(slide)} title={t("common.edit")} aria-label={t("library.editNamed", { title: slide.name })}>
                <Pencil size={13} />
              </button>
              <ConfirmButton
                className="btn btn-icon !h-7 !w-7 shadow-pop hover:!text-danger"
                heading={t("confirm.deleteNamed", { name: slide.name })}
                message={t("confirm.slideText")}
                title={t("slides.deleteTitle")}
                onConfirm={() => remove(slide.id)}
              >
                <Trash2 size={13} />
              </ConfirmButton>
            </div>
            <span className="pointer-events-none absolute top-1.5 left-1.5 hidden rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-ink group-hover:block">
              {justAdded === slide.id ? t("library.added") : t("slides.clickToAdd")}
            </span>
          </li>
        ))}
        {slides.length === 0 && (
          <li className="col-span-full">
            <EmptyState icon={<LayoutTemplate size={20} />} title={t("slides.emptyTitle")}>
              {t("slides.emptyText")}
            </EmptyState>
          </li>
        )}
      </ul>

      {applyTo && (
        <AlertDialog
          tone="accent"
          icon={<BookmarkCheck size={20} />}
          title={t("sync.playlistsTitle")}
          confirmLabel={t("sync.playlistsYes")}
          cancelLabel={t("sync.playlistsNo")}
          onCancel={() => setApplyTo(null)}
          onConfirm={() => {
            apply(applyTo.slideId);
            setApplyTo(null);
          }}
        >
          <p>{t("sync.playlistsText")}</p>
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
            <div className="text-xs font-bold text-ink-3">{t("count.playlist", { count: applyTo.names.length })}</div>
            <div className="mt-0.5 text-[13px] text-ink">
              {applyTo.names.slice(0, 5).join(", ")}
              {applyTo.names.length > 5 ? "…" : ""}
            </div>
          </div>
        </AlertDialog>
      )}
    </>
  );
}

/** First slide of an item, drawn small. */
export function Thumbnail({ item }: { item: ItemData }) {
  const playlist = useAppStore(activePlaylist);
  const church = useAppStore((s) => s.church);
  const themes = useAppStore((s) => s.themes);
  const look = useSlideLook();
  const slide = useMemo(() => {
    const preview = { ...item, id: "thumb" } as PlaylistItem;
    return buildPlaylistSlides({ ...playlist, items: [preview] }, [], {
      maxLines: 8,
      themeIdFor: (i) => resolveThemeId({ item: i, playlist, church }, themes),
    }).slides[0];
  }, [item, playlist, church, themes]);
  return (
    <div className="pointer-events-none aspect-video overflow-hidden rounded-md ring-1 ring-line group-hover:ring-2 group-hover:ring-accent">
      <SlideView slide={slide} {...look(slide)} />
    </div>
  );
}
