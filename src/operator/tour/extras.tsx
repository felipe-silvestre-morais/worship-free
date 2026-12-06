import {
  BookOpen,
  BookmarkPlus,
  Contact,
  Eye,
  Film,
  GalleryHorizontal,
  GripVertical,
  HandCoins,
  Hourglass,
  Image,
  LayoutDashboard,
  Megaphone,
  Pencil,
  SlidersHorizontal,
  Timer,
  X,
  type LucideIcon,
  Droplets,
  Wine,
} from "lucide-react";
import { tk, type MessageKey } from "../../i18n/core";
import { useT } from "../../i18n/react";

// Little pictures and lists shown inside some tour cards.

const TOOLS: { icon: LucideIcon; label: MessageKey }[] = [
  { icon: GripVertical, label: "playlist.drag" },
  { icon: Eye, label: "playlist.hide" },
  { icon: Pencil, label: "common.edit" },
  { icon: BookmarkPlus, label: "playlist.saveToLibrary" },
  { icon: SlidersHorizontal, label: "playlist.songOptions" },
  { icon: X, label: "playlist.remove" },
];

/** The buttons that appear on an item in the service order, with what each one does. */
export function ToolsLegend() {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
      {TOOLS.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2 text-[12.5px] leading-tight text-ink-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-2">
            <Icon size={14} />
          </span>
          <span className="min-w-0">{tk(label)}</span>
        </li>
      ))}
    </ul>
  );
}

const Kbd = ({ children }: { children: string }) => (
  <kbd className="inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-line-strong border-b-[3px] bg-surface-2 px-2 text-xs font-bold text-ink shadow-sm">
    {children}
  </kbd>
);

const KEYS: { keys: string[]; label: MessageKey }[] = [
  { keys: ["←", "→", "Space"], label: "tour.key.move" },
  { keys: ["B"], label: "stage.blackButton" },
  { keys: ["W"], label: "stage.whiteButton" },
  { keys: ["L"], label: "stage.logoButton" },
  { keys: ["F"], label: "stage.freezeButton" },
  { keys: ["Esc"], label: "tour.key.stop" },
];

/** The main keys for presenting, drawn as keycaps. */
export function KeysLegend() {
  return (
    <ul className="mt-3 space-y-1.5">
      {KEYS.map(({ keys, label }) => (
        <li key={label} className="flex items-center gap-3">
          <span className="flex w-[8.5rem] shrink-0 gap-1">
            {keys.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </span>
          <span className="text-[13px] text-ink-2">{tk(label)}</span>
        </li>
      ))}
    </ul>
  );
}

const KINDS: { icon: LucideIcon; name: MessageKey; hint: MessageKey }[] = [
  { icon: LayoutDashboard, name: "kind.text", hint: "slides.hintText" },
  { icon: BookOpen, name: "kind.scripture", hint: "slides.hintScripture" },
  { icon: Megaphone, name: "kind.announcements", hint: "slides.hintAnnouncements" },
  { icon: Image, name: "kind.image", hint: "slides.hintImage" },
  { icon: Film, name: "kind.video", hint: "slides.hintVideo" },
  { icon: Timer, name: "kind.countdown", hint: "slides.hintCountdown" },
  { icon: Hourglass, name: "kind.servicestart", hint: "slides.hintServiceStart" },
  { icon: GalleryHorizontal, name: "kind.spotlight", hint: "slides.hintSpotlight" },
  { icon: HandCoins, name: "kind.offering", hint: "slides.hintOffering" },
  { icon: Wine, name: "kind.communion", hint: "slides.hintCommunion" },
  { icon: Droplets, name: "kind.baptism", hint: "slides.hintBaptism" },
  { icon: Contact, name: "kind.contact", hint: "slides.hintContact" },
];

/** Every kind of slide you can add, with a line about what it is for. */
export function KindsGallery() {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2">
      {KINDS.map(({ icon: Icon, name, hint }) => (
        <li key={name} className="flex items-start gap-2.5 rounded-lg border border-line bg-surface-2 p-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
            <Icon size={15} />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-bold text-ink">{tk(name)}</span>
            <span className="block text-xs leading-snug text-ink-3">{tk(hint)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Three good first things to do. */
export function Checklist() {
  useT();
  const items: MessageKey[] = ["tour.done.1", "tour.done.2", "tour.done.3"];
  return (
    <ol className="mx-auto mt-4 max-w-sm space-y-2 text-left">
      {items.map((key, i) => (
        <li key={key} className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink">
            {i + 1}
          </span>
          {tk(key)}
        </li>
      ))}
    </ol>
  );
}
