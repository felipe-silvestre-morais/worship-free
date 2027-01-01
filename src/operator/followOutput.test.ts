import { describe, expect, it } from "vitest";
import type { FollowState } from "../lib/followWords";
import { followForOutput } from "./followOutput";

const f: FollowState = { slideKey: "a:0:0", words: [{ word: 0, at: 9, end: 11 }], position: 10, sentAt: 1000, speed: 1, playing: true };
const now = 2000;

describe("followForOutput", () => {
  it("sends every change while the screen is live", () => {
    const later = { ...f, position: 11, sentAt: 2000 };
    expect(followForOutput({ follow: later, frozen: false, last: f, now })).toEqual({ send: true, follow: later });
    expect(followForOutput({ follow: f, frozen: false, last: undefined, now })).toEqual({ send: true, follow: f });
  });

  it("doesn't send the same thing twice", () => {
    expect(followForOutput({ follow: f, frozen: false, last: f, now }).send).toBe(false);
    expect(followForOutput({ follow: undefined, frozen: false, last: undefined, now }).send).toBe(false);
  });

  it("says when there is nothing more to follow", () => {
    expect(followForOutput({ follow: undefined, frozen: false, last: f, now })).toEqual({ send: true, follow: undefined });
  });

  it("stands still when frozen, then sends nothing until it is unfrozen", () => {
    const still = followForOutput({ follow: f, frozen: true, last: f, now });
    expect(still).toEqual({ send: true, follow: { ...f, position: 11, sentAt: 2000, playing: false } });
    const later = { ...f, slideKey: "a:0:1", sentAt: 3000 };
    expect(followForOutput({ follow: later, frozen: true, last: still.follow, now: 3000 }).send).toBe(false);
    expect(followForOutput({ follow: undefined, frozen: true, last: still.follow, now: 3000 }).send).toBe(false);
    expect(followForOutput({ follow: later, frozen: false, last: still.follow, now: 3000 })).toEqual({ send: true, follow: later });
  });

  it("shows no words being sung when the music starts on a frozen screen", () => {
    expect(followForOutput({ follow: f, frozen: true, last: undefined, now }).send).toBe(false);
  });
});
