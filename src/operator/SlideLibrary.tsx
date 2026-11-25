import { BookOpen, Film, Image, LayoutTemplate, Megaphone, Pencil, Plus, Timer, Trash2, Type, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { SlideView } from "../components/SlideView";
import { ConfirmButton, EmptyState, Popup } from "../components/ui";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import type { ItemData, LibrarySlide, PlaylistItem } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import { KIND_NAMES, type EditableKind, type ItemEditRequest } from "./ItemEditor";
import { useSlideLook } from "./useSlideLook";

const LIBRARY_KINDS: { kind: EditableKind; icon: LucideIcon; hint: string }[] = [
  { kind: "text", icon: Type, hint: "Free layout: text, pictures, shapes" },
  { kind: "announcements", icon: Megaphone, hint: "Notices with icons" },
  { kind: "scripture", icon: BookOpen, hint: "A reading you use often" },
  { kind: "image", icon: Image, hint: "A picture" },
  { kind: "video", icon: Film, hint: "A video or motion loop" },
  { kind: "countdown", icon: Timer, hint: "Countdown before the service" },
];

/** A sensible name for a slide saved to the library. */
export function slideName(item: ItemData): string {
  switch (item.kind) {
    case "text":
      return item.title || item.body.split("\n").find((l) => l.trim()) || "Text slide";
    case "scripture":
      return item.reference || "Reading";
    case "announcements":
      return item.heading || "Announcements";
    case "image":
      return item.caption || item.name || "Picture";
    case "video":
      return item.name || "Video";
    case "countdown":
      return item.title || "Countdown";
    default:
      return KIND_NAMES[item.kind];
  }
}

/** The slides library: slides made once (welcome, offering, notices…) and added to any service. */
export function SlideLibrary({ onEditItem }: { onEditItem: (request: ItemEditRequest) => void }) {
  const slides = useAppStore((s) => s.slideLibrary);
  const save = useAppStore((s) => s.saveLibrarySlide);
  const remove = useAppStore((s) => s.deleteLibrarySlide);
  const use = useAppStore((s) => s.useLibrarySlide);
  const [choosing, setChoosing] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const create = (kind: EditableKind) => {
    setChoosing(false);
    onEditItem({
      kind,
      saveLabel: "Save to library",
      onSave: (item) => save({ name: slideName(item), item }),
    });
  };

  const edit = (slide: LibrarySlide) =>
    onEditItem({
      item: { ...slide.item, id: slide.id } as PlaylistItem,
      saveLabel: "Save to library",
      onSave: (item) => save({ id: slide.id, name: slideName(item), item }),
    });

  const add = (slide: LibrarySlide) => {
    use(slide.id);
    setJustAdded(slide.id);
    setTimeout(() => setJustAdded((id) => (id === slide.id ? null : id)), 1200);
  };

  return (
    <>
      <div className="flex items-center gap-2 px-4 pt-3 pb-3">
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-3">Make a slide once, use it every week.</p>
        <div className="relative">
          <button className="btn btn-primary" onClick={() => setChoosing(!choosing)} aria-expanded={choosing}>
            <Plus size={15} strokeWidth={2.5} /> New slide
          </button>
          {choosing && (
            <Popup onClose={() => setChoosing(false)} className="w-72">
              <div className="px-1.5 pt-0.5 pb-1.5 text-[13px] font-bold text-ink-2">What kind of slide?</div>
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
                    <span className="block text-sm font-bold text-ink">{KIND_NAMES[kind]}</span>
                    <span className="block truncate text-xs text-ink-3">{hint}</span>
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
              title="Add to the playlist"
            >
              <Thumbnail item={slide.item} />
              <div className="mt-1.5 truncate text-[13.5px] font-bold text-ink">{slide.name}</div>
              <div className="text-xs text-ink-3">{KIND_NAMES[slide.item.kind]}</div>
            </button>
            <div className="absolute top-1.5 right-1.5 hidden gap-1 group-focus-within:flex group-hover:flex">
              <button className="btn btn-icon !h-7 !w-7 shadow-pop" onClick={() => edit(slide)} title="Edit" aria-label={`Edit ${slide.name}`}>
                <Pencil size={13} />
              </button>
              <ConfirmButton
                className="btn btn-icon !h-7 !w-7 shadow-pop hover:!text-danger"
                confirmLabel="Delete?"
                title="Delete from the library (playlists keep their copy)"
                onConfirm={() => remove(slide.id)}
              >
                <Trash2 size={13} />
              </ConfirmButton>
            </div>
            <span className="pointer-events-none absolute top-1.5 left-1.5 hidden rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-ink group-hover:block">
              {justAdded === slide.id ? "Added" : "Click to add"}
            </span>
          </li>
        ))}
        {slides.length === 0 && (
          <li className="col-span-full">
            <EmptyState icon={<LayoutTemplate size={20} />} title="No saved slides yet">
              Make a welcome, offering or notices slide here, or save one from the service with the bookmark button.
            </EmptyState>
          </li>
        )}
      </ul>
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
