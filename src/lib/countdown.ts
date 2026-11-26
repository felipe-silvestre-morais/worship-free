import type { CountdownConfig } from "./types";

/** Seconds left (never negative). `shownAt` and `now` are epoch milliseconds. */
export function remainingSeconds(config: CountdownConfig, shownAt: number, now: number): number {
  if (config.mode === "manual") return Infinity; // never runs out by itself
  if (config.mode === "duration") {
    return Math.max(0, Math.ceil(config.seconds - (now - shownAt) / 1000));
  }
  const match = config.until.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 0;
  const target = new Date(now);
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return Math.max(0, Math.ceil((target.getTime() - now) / 1000));
}

/**
 * When the countdown reaches zero (epoch ms). For "until", that is the time of day on the day
 * the slide was shown; if it had already passed, the result is before `shownAt`.
 */
export function countdownEndsAt(config: CountdownConfig, shownAt: number): number {
  if (config.mode === "manual") return shownAt; // no end of its own
  if (config.mode === "duration") return shownAt + config.seconds * 1000;
  const match = config.until.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return shownAt;
  const target = new Date(shownAt);
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return target.getTime();
}

/** 75 → "1:15", 3725 → "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
