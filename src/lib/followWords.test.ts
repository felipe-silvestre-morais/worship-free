import { describe, expect, it } from "vitest";
import { dotsFilled, paused, positionAt, wordFill, type FollowState } from "./followWords";

const f: FollowState = {
  slideKey: "a:0:0",
  words: [{ word: 0, at: 9, end: 11 }],
  count: { beats: [6.6, 7.4, 8.2], until: 9 },
  position: 10,
  sentAt: 1000,
  speed: 1.15,
  playing: true,
};

describe("positionAt", () => {
  it("runs on at the music's speed", () => {
    expect(positionAt(f, 2000)).toBeCloseTo(11.15);
  });

  it("stands still while paused", () => {
    expect(positionAt({ ...f, playing: false }, 2000)).toBe(10);
  });

  it("doesn't run ahead for more than 3 seconds without news", () => {
    expect(positionAt(f, 60_000)).toBeCloseTo(10 + 3 * 1.15);
  });

  it("never goes backwards", () => {
    expect(positionAt(f, 500)).toBe(10);
  });
});

describe("paused", () => {
  it("is the same moment, standing still", () => {
    const still = paused(f, 2000);
    expect(positionAt(still, 9000)).toBeCloseTo(11.15);
  });
});

describe("wordFill", () => {
  it("goes from 0 to 1 while the word is sung", () => {
    expect([8, 9, 10, 11, 12].map((p) => wordFill({ at: 9, end: 11 }, p))).toEqual([0, 0, 0.5, 1, 1]);
  });

  it("fills a word without a length at once", () => {
    expect([8.9, 9].map((p) => wordFill({ at: 9, end: 9 }, p))).toEqual([0, 1]);
  });
});

describe("dotsFilled", () => {
  it("counts the beats, then goes when the singing starts", () => {
    expect([6.5, 6.6, 7.5, 8.9, 9].map((p) => dotsFilled(f, p))).toEqual([undefined, 1, 2, 3, undefined]);
  });

  it("is nothing on a slide without a count-in", () => {
    expect(dotsFilled({ ...f, count: undefined }, 7)).toBeUndefined();
  });
});
