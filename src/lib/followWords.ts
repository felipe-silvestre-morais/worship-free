// Which word is being sung right now. The player says now and then where the music is; every window
// works out the moments in between with its own clock, so the colour moves smoothly.

import type { SungSlide } from "./musicTimeline";

export interface FollowState extends SungSlide {
  /** The slide being sung. A window showing another slide shows plain words. */
  slideKey: string;
  /** Seconds in the track, at `sentAt` (epoch ms). */
  position: number;
  sentAt: number;
  speed: number;
  playing: boolean;
}

/** If the player goes quiet for longer than this (ms), the words wait for it. It speaks every second. */
const MAX_AHEAD = 3000;

export function positionAt(f: FollowState, now: number): number {
  if (!f.playing) return f.position;
  return f.position + (Math.min(MAX_AHEAD, Math.max(0, now - f.sentAt)) / 1000) * f.speed;
}

/** The same moment, standing still. */
export const paused = (f: FollowState, now: number): FollowState => ({ ...f, position: positionAt(f, now), sentAt: now, playing: false });

/** How much of a word has been sung, 0 to 1. */
export function wordFill({ at, end }: { at: number; end: number }, position: number): number {
  if (position < at) return 0;
  return position >= end ? 1 : (position - at) / (end - at);
}

/** How many dots of the count-in are filled, or undefined when there is nothing to count. */
export function dotsFilled({ count }: Pick<FollowState, "count">, position: number): number | undefined {
  if (!count || position >= count.until) return undefined;
  return count.beats.filter((beat) => beat <= position).length || undefined;
}
