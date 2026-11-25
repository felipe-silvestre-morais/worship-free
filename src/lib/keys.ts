import type { createPresenterStore } from "./presenter";

// Presenter keyboard shortcuts (PRODUCT_PLAN.md §9), shared by the operator and output windows.

export type PresenterAction =
  | "next"
  | "prev"
  | "nextItem"
  | "prevItem"
  | "firstOfItem"
  | "lastOfItem"
  | "chorus"
  | `verse${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`
  | "black"
  | "white"
  | "logo"
  | "freeze"
  | "start"
  | "stop"
  | "help";

const KEY_MAP: Record<string, PresenterAction> = {
  ArrowRight: "next",
  PageDown: "next",
  " ": "next",
  ArrowLeft: "prev",
  PageUp: "prev",
  Backspace: "prev",
  ArrowDown: "nextItem",
  n: "nextItem",
  ArrowUp: "prevItem",
  p: "prevItem",
  Home: "firstOfItem",
  End: "lastOfItem",
  c: "chorus",
  b: "black",
  ".": "black", // many presentation clickers send "." for black screen
  w: "white",
  l: "logo",
  f: "freeze",
  F5: "start",
  Escape: "stop",
  "?": "help",
};

/** Shortcut list for the help overlay. */
export const SHORTCUTS: [keys: string, description: string][] = [
  ["→  Space  Page Down", "Next slide"],
  ["←  Backspace  Page Up", "Previous slide"],
  ["↓  N", "Next song / item"],
  ["↑  P", "Previous song / item (first press: start of this one)"],
  ["Home  End", "First / last slide of this song"],
  ["1 – 9", "Jump to that verse of this song"],
  ["C", "Jump to the next chorus / refrain"],
  ["B  .", "Black screen on / off"],
  ["W", "White screen on / off"],
  ["L", "Logo screen on / off"],
  ["F", "Freeze the projector (move ahead without the audience seeing)"],
  ["F5  /  Esc", "Start / stop presenting"],
  ["?", "Show this help"],
];

/** Map a KeyboardEvent.key to an action, or null. */
export function actionForKey(key: string): PresenterAction | null {
  if (/^[1-9]$/.test(key)) return `verse${Number(key)}` as PresenterAction;
  return KEY_MAP[key] ?? KEY_MAP[key.toLowerCase()] ?? null;
}

type Store = ReturnType<typeof createPresenterStore>;

export interface ActionHandlers {
  onStart: () => void;
  onStop: () => void;
  onHelp: () => void;
}

export function runAction(action: PresenterAction, store: Store, handlers: ActionHandlers): void {
  const s = store.getState();
  if (action.startsWith("verse")) return s.goToVerse(Number(action.slice(5)));

  switch (action) {
    case "next":
      return s.nextSlide();
    case "prev":
      return s.prevSlide();
    case "nextItem":
      return s.nextItem();
    case "prevItem":
      return s.prevItem();
    case "firstOfItem":
      return s.firstOfItem();
    case "lastOfItem":
      return s.lastOfItem();
    case "chorus":
      return s.goToChorus();
    case "black":
    case "white":
    case "logo":
      return s.toggleScreen(action);
    case "freeze":
      return s.toggleFreeze();
    case "start":
      return handlers.onStart();
    case "stop":
      return handlers.onStop();
    case "help":
      return handlers.onHelp();
  }
}

/** True when a key press should be left alone (typing, drag handles, Space on a button, modifiers). */
export function shouldIgnoreKey(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  if (event.ctrlKey || event.metaKey || event.altKey) return true;
  if (!target || typeof target.closest !== "function") return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return true;
  if (target.closest("[data-no-nav]")) return true;
  if ((event.key === " " || event.key === "Enter") && target.closest("button")) return true;
  return false;
}
