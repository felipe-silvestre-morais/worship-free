// What the projector hears about the words being sung.

import { paused, type FollowState } from "../lib/followWords";

/** `last` is what the projector was told before. While the screen is frozen, its picture stands still. */
export function followForOutput({ follow, frozen, last, now }: { follow?: FollowState; frozen: boolean; last?: FollowState; now: number }): {
  send: boolean;
  follow?: FollowState;
} {
  if (!frozen) return { send: follow !== last, follow };
  return last?.playing ? { send: true, follow: paused(last, now) } : { send: false, follow: last };
}
