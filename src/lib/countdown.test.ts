import { describe, expect, it } from "vitest";
import { countdownEndsAt, formatClock, remainingSeconds } from "./countdown";

describe("remainingSeconds", () => {
  it("counts down from when the slide was shown", () => {
    const cfg = { mode: "duration" as const, seconds: 300, until: "" };
    expect(remainingSeconds(cfg, 1_000_000, 1_000_000)).toBe(300);
    expect(remainingSeconds(cfg, 1_000_000, 1_000_000 + 61_500)).toBe(239);
    expect(remainingSeconds(cfg, 1_000_000, 1_000_000 + 999_000)).toBe(0);
  });

  it("counts down to a clock time today", () => {
    const now = new Date(2026, 10, 29, 10, 25, 30).getTime();
    expect(remainingSeconds({ mode: "until", seconds: 0, until: "10:30" }, now, now)).toBe(270);
    expect(remainingSeconds({ mode: "until", seconds: 0, until: "09:00" }, now, now)).toBe(0);
    expect(remainingSeconds({ mode: "until", seconds: 0, until: "bad" }, now, now)).toBe(0);
  });
});

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});

describe("countdownEndsAt", () => {
  it("adds the duration to when the slide was shown", () => {
    expect(countdownEndsAt({ mode: "duration", seconds: 90, until: "" }, 1_000)).toBe(91_000);
  });

  it("uses the time of day on the day it was shown", () => {
    const shownAt = new Date(2026, 10, 29, 10, 0, 0).getTime();
    expect(countdownEndsAt({ mode: "until", seconds: 0, until: "10:30" }, shownAt)).toBe(new Date(2026, 10, 29, 10, 30).getTime());
    expect(countdownEndsAt({ mode: "until", seconds: 0, until: "09:00" }, shownAt)).toBeLessThan(shownAt);
  });
});