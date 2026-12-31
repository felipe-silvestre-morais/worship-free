import { createStore } from "zustand/vanilla";
import type { ResolvedSlide } from "./types";

/** What the output window shows. "normal" = the current slide. */
export type ScreenMode = "normal" | "black" | "white" | "logo";

export interface PresenterState {
  slides: ResolvedSlide[];
  /** Index in `slides` where each playlist item begins. */
  itemStarts: number[];
  index: number;
  screen: ScreenMode;
  /** When the current slide was first shown (epoch ms). Countdowns count from here. */
  shownAt: number;
  /** While frozen, the output window keeps showing what it had; the operator can move ahead. */
  frozen: boolean;

  load: (slides: ResolvedSlide[], itemStarts: number[]) => void;
  goTo: (index: number) => void;
  /**
   * Go to the slide with this key because the music got there. Unlike a press on Next, a black,
   * white or logo screen stays. A key that is not in the service does nothing.
   */
  followTo: (slideKey: string) => void;
  nextSlide: () => void;
  prevSlide: () => void;
  nextItem: () => void;
  prevItem: () => void;
  firstOfItem: () => void;
  lastOfItem: () => void;
  /** Jump to "Verse n" of the current song. */
  goToVerse: (n: number) => void;
  /** Jump to the next chorus/refrain of the current song (wraps to the first one). */
  goToChorus: () => void;
  toggleScreen: (mode: Exclude<ScreenMode, "normal">) => void;
  toggleFreeze: () => void;
  current: () => ResolvedSlide | undefined;
  /** [start, end) slide indexes of the item that contains slide `index`. */
  itemRange: (index?: number) => [number, number];
}

/** Index into `itemStarts` of the item that contains slide `index`. */
function itemAt(itemStarts: number[], index: number): number {
  let found = 0;
  for (let i = 0; i < itemStarts.length; i++) {
    if (itemStarts[i] <= index) found = i;
  }
  return found;
}

export function createPresenterStore(now: () => number = Date.now) {
  return createStore<PresenterState>()((set, get) => {
    /** Move to `target` (clamped). Resets the screen mode only if the slide really changed. */
    const move = (target: number) => {
      const { slides, index } = get();
      if (slides.length === 0) return;
      const next = Math.min(Math.max(target, 0), slides.length - 1);
      if (next === index) return;
      set({ index: next, screen: "normal", shownAt: now() });
    };

    const itemRange = (index = get().index): [number, number] => {
      const { itemStarts, slides } = get();
      if (itemStarts.length === 0) return [0, slides.length];
      const i = itemAt(itemStarts, index);
      return [itemStarts[i], itemStarts[i + 1] ?? slides.length];
    };

    return {
      slides: [],
      itemStarts: [],
      index: 0,
      screen: "normal",
      shownAt: now(),
      frozen: false,

      load: (slides, itemStarts) =>
        set((state) => {
          // Stay on the slide being shown, even if items above it came or went. If it is gone, stay in its place.
          const same = slides.findIndex((s) => s.key === state.slides[state.index]?.key);
          const index = same >= 0 ? same : Math.min(state.index, Math.max(slides.length - 1, 0));
          // Restart countdown timing only if a different slide is now current.
          const changed = state.slides[state.index]?.key !== slides[index]?.key;
          return { slides, itemStarts, index, shownAt: changed ? now() : state.shownAt };
        }),

      goTo: (index) => move(index),
      followTo: (slideKey) => {
        const { slides, index } = get();
        const target = slides.findIndex((s) => s.key === slideKey);
        if (target >= 0 && target !== index) set({ index: target, shownAt: now() });
      },
      nextSlide: () => move(get().index + 1),
      prevSlide: () => move(get().index - 1),

      nextItem: () => {
        const { itemStarts, index } = get();
        const next = itemStarts[itemAt(itemStarts, index) + 1];
        if (next !== undefined) move(next);
      },

      prevItem: () => {
        const { itemStarts, index } = get();
        if (itemStarts.length === 0) return;
        const currentItem = itemAt(itemStarts, index);
        // First press returns to the start of this item; a second press goes to the previous one.
        if (index > itemStarts[currentItem]) move(itemStarts[currentItem]);
        else move(itemStarts[Math.max(currentItem - 1, 0)]);
      },

      firstOfItem: () => move(itemRange()[0]),
      lastOfItem: () => move(itemRange()[1] - 1),

      goToVerse: (n) => {
        const [start, end] = itemRange();
        const { slides } = get();
        for (let i = start; i < end; i++) {
          if (slides[i].kind === "song" && new RegExp(`^Verse ${n}\\b`).test(slides[i].label)) return move(i);
        }
      },

      goToChorus: () => {
        const [start, end] = itemRange();
        const { slides, index } = get();
        const isChorusStart = (i: number) =>
          /^(Chorus|Refrain)/.test(slides[i].label) && !/\(([2-9]|\d\d+)\/\d+\)$/.test(slides[i].label);
        for (let i = index + 1; i < end; i++) if (isChorusStart(i)) return move(i);
        for (let i = start; i <= index; i++) if (isChorusStart(i)) return move(i);
      },

      toggleScreen: (mode) => set((state) => ({ screen: state.screen === mode ? "normal" : mode })),
      toggleFreeze: () => set((state) => ({ frozen: !state.frozen })),

      current: () => get().slides[get().index],
      itemRange,
    };
  });
}

/** The app-wide presenter, used by the operator window. */
export const presenter = createPresenterStore();
