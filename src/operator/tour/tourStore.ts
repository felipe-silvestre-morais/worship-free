import { create } from "zustand";
import { STEPS } from "./steps";

const SEEN_KEY = "worshipfree.tour-seen";

/** Has the tour been shown (finished or skipped) on this computer? */
export function tourSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "yes";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "yes");
  } catch {
    // Not remembered, that's all.
  }
}

interface TourState {
  active: boolean;
  /** Index in STEPS. */
  index: number;
  /** The furthest step reached, to tick off chapters in the menu. */
  reached: number;
  /** The chapter list is open. */
  menu: boolean;
  start: (index?: number) => void;
  next: () => void;
  back: () => void;
  goTo: (index: number) => void;
  toggleMenu: (open?: boolean) => void;
  /** Leave the tour (finished or not). It won't start by itself again. */
  close: () => void;
}

const clamp = (n: number) => Math.min(Math.max(n, 0), STEPS.length - 1);

/** The guided tour: where it is, and whether it is showing. */
export const useTour = create<TourState>((set, get) => ({
  active: false,
  index: 0,
  reached: 0,
  menu: false,
  start: (index = 0) => set({ active: true, index: clamp(index), reached: clamp(index), menu: false }),
  next: () => {
    const { index } = get();
    if (index >= STEPS.length - 1) return get().close();
    const to = index + 1;
    set((s) => ({ index: to, reached: Math.max(s.reached, to), menu: false }));
  },
  back: () => set((s) => ({ index: clamp(s.index - 1), menu: false })),
  goTo: (index) => set((s) => ({ index: clamp(index), reached: Math.max(s.reached, clamp(index)), menu: false })),
  toggleMenu: (open) => set((s) => ({ menu: open ?? !s.menu })),
  close: () => {
    markSeen();
    set({ active: false, menu: false });
  },
}));

/** What the app has to show for the current step (a dialog, a library tab…), if the tour is showing. */
export const tourUi = (s: TourState) => (s.active ? STEPS[s.index].ui : undefined);
