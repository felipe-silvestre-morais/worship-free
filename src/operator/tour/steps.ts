import { Bookmark, Compass, LayoutDashboard, ListMusic, MonitorPlay, Palette, PartyPopper, Sparkles, type LucideIcon } from "lucide-react";
import type { MessageKey } from "../../i18n/core";

// The guided tour: what it says, and which part of the screen it points at.
// Steps point at elements marked with data-tour="name" (search for it in the components).

export type ChapterId = "around" | "build" | "slides" | "library" | "present" | "yours";

export interface Chapter {
  id: ChapterId;
  icon: LucideIcon;
  title: MessageKey;
}

export const CHAPTERS: Chapter[] = [
  { id: "around", icon: Compass, title: "tour.ch.around" },
  { id: "build", icon: ListMusic, title: "tour.ch.build" },
  { id: "slides", icon: LayoutDashboard, title: "tour.ch.slides" },
  { id: "library", icon: Bookmark, title: "tour.ch.library" },
  { id: "present", icon: MonitorPlay, title: "tour.ch.present" },
  { id: "yours", icon: Palette, title: "tour.ch.yours" },
];

/** Extra things shown in a step's card, under its text (see extras.tsx). */
export type StepExtra = "tools" | "keys" | "kinds" | "checklist";

export interface TourStep {
  id: string;
  /** Missing for the welcome and the last step. */
  chapter?: ChapterId;
  icon: LucideIcon;
  title: MessageKey;
  text: MessageKey;
  /** The data-tour name of the element to light up. Missing = a card in the middle of the screen. */
  target?: string;
  placement?: "top" | "bottom" | "left" | "right";
  extra?: StepExtra;
  /** What the app must show for this step to make sense. */
  ui?: { dialog?: "song"; libraryTab?: "songs" | "slides"; showLibrary?: boolean };
  /** The welcome and the last step are bigger and have their own buttons. */
  hero?: boolean;
}

export const STEPS: TourStep[] = [
  { id: "welcome", icon: Sparkles, title: "tour.welcome.title", text: "tour.welcome.text", hero: true },

  // --- Find your way around
  { id: "library", chapter: "around", icon: Compass, title: "tour.library.title", text: "tour.library.text", target: "library", placement: "right", ui: { libraryTab: "songs", showLibrary: true } },
  { id: "search", chapter: "around", icon: Compass, title: "tour.search.title", text: "tour.search.text", target: "song-search", placement: "right", ui: { libraryTab: "songs", showLibrary: true } },
  { id: "newsong", chapter: "around", icon: Compass, title: "tour.newsong.title", text: "tour.newsong.text", target: "new-song", placement: "right", ui: { libraryTab: "songs", showLibrary: true } },
  { id: "editor", chapter: "around", icon: Compass, title: "tour.editor.title", text: "tour.editor.text", target: "song-lyrics", placement: "right", ui: { dialog: "song" } },
  { id: "playlist", chapter: "around", icon: Compass, title: "tour.playlist.title", text: "tour.playlist.text", target: "playlist", placement: "right" },
  { id: "stage", chapter: "around", icon: Compass, title: "tour.stage.title", text: "tour.stage.text", target: "preview", placement: "left" },

  // --- Build a service
  { id: "head", chapter: "build", icon: ListMusic, title: "tour.head.title", text: "tour.head.text", target: "playlist-head", placement: "bottom" },
  { id: "templates", chapter: "build", icon: ListMusic, title: "tour.templates.title", text: "tour.templates.text", target: "templates", placement: "bottom" },
  { id: "rows", chapter: "build", icon: ListMusic, title: "tour.rows.title", text: "tour.rows.text", target: "playlist-list", placement: "right", extra: "tools" },

  // --- Slide types
  { id: "add", chapter: "slides", icon: LayoutDashboard, title: "tour.add.title", text: "tour.add.text", target: "add-slides", placement: "top" },
  { id: "kinds", chapter: "slides", icon: LayoutDashboard, title: "tour.kinds.title", text: "tour.kinds.text", extra: "kinds" },

  // --- Slides library
  { id: "slidestab", chapter: "library", icon: Bookmark, title: "tour.slidestab.title", text: "tour.slidestab.text", target: "library", placement: "right", ui: { libraryTab: "slides", showLibrary: true } },
  { id: "linked", chapter: "library", icon: Bookmark, title: "tour.linked.title", text: "tour.linked.text", target: "playlist", placement: "right", ui: { libraryTab: "slides", showLibrary: true } },

  // --- Present
  { id: "present", chapter: "present", icon: MonitorPlay, title: "tour.present.title", text: "tour.present.text", target: "present", placement: "bottom", ui: { libraryTab: "songs" } },
  { id: "keys", chapter: "present", icon: MonitorPlay, title: "tour.keys.title", text: "tour.keys.text", target: "screen-controls", placement: "left", extra: "keys" },
  { id: "remote", chapter: "present", icon: MonitorPlay, title: "tour.remote.title", text: "tour.remote.text", target: "remote", placement: "bottom" },

  // --- Make it yours
  { id: "settings", chapter: "yours", icon: Palette, title: "tour.settings.title", text: "tour.settings.text", target: "settings", placement: "bottom" },
  { id: "theme", chapter: "yours", icon: Palette, title: "tour.theme.title", text: "tour.theme.text", target: "playlist-theme", placement: "bottom" },

  { id: "done", icon: PartyPopper, title: "tour.done.title", text: "tour.done.text", extra: "checklist", hero: true },
];

/** Index of each chapter's first step. */
export const chapterStart = (id: ChapterId): number => STEPS.findIndex((s) => s.chapter === id);
export const stepsIn = (id: ChapterId): number => STEPS.filter((s) => s.chapter === id).length;
