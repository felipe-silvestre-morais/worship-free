import { beforeEach, describe, expect, it } from "vitest";
import { createPresenterStore } from "./presenter";
import type { ResolvedSlide } from "./types";

const slide = (key: string): ResolvedSlide => ({ key, kind: "song", label: key, lines: [key] });

// Two items: [a0 a1 a2] and [b0 b1]
const slides = ["a0", "a1", "a2", "b0", "b1"].map(slide);
const itemStarts = [0, 3];

let store: ReturnType<typeof createPresenterStore>;

beforeEach(() => {
  store = createPresenterStore();
  store.getState().load(slides, itemStarts);
});

describe("presenter navigation", () => {
  it("starts at the first slide", () => {
    expect(store.getState().index).toBe(0);
  });

  it("moves to the next and previous slide", () => {
    store.getState().nextSlide();
    store.getState().nextSlide();
    expect(store.getState().index).toBe(2);
    store.getState().prevSlide();
    expect(store.getState().index).toBe(1);
  });

  it("stays on the last slide at the end and the first at the start", () => {
    store.getState().prevSlide();
    expect(store.getState().index).toBe(0);
    for (let i = 0; i < 10; i++) store.getState().nextSlide();
    expect(store.getState().index).toBe(4);
  });

  it("jumps to the next item", () => {
    store.getState().nextItem();
    expect(store.getState().index).toBe(3);
  });

  it("jumps back to the start of the current item, then to the previous item", () => {
    store.getState().goTo(2); // inside item 0
    store.getState().prevItem();
    expect(store.getState().index).toBe(0);
    store.getState().goTo(4); // inside item 1
    store.getState().prevItem();
    expect(store.getState().index).toBe(3);
    store.getState().prevItem();
    expect(store.getState().index).toBe(0);
  });

  it("does nothing on an empty playlist", () => {
    store.getState().load([], []);
    store.getState().nextSlide();
    store.getState().nextItem();
    expect(store.getState().index).toBe(0);
    expect(store.getState().current()).toBeUndefined();
  });

  it("stays on the slide being shown when something above it is added or removed", () => {
    store.getState().goTo(3);
    const shownAt = store.getState().shownAt;
    store.getState().load([slide("new"), ...slides], [0, 1, 4]);
    expect(store.getState().current()?.key).toBe("b0");
    expect(store.getState().shownAt).toBe(shownAt);
    store.getState().load(slides.slice(3), [0]);
    expect(store.getState().current()?.key).toBe("b0");
  });

  it("clamps the index when a shorter playlist is loaded", () => {
    store.getState().goTo(4);
    store.getState().load(slides.slice(0, 2), [0]);
    expect(store.getState().index).toBe(1);
  });
});

describe("jumps inside a song", () => {
  const songSlides: ResolvedSlide[] = [
    { key: "x:0", kind: "song", label: "Verse 1", lines: [] },
    { key: "x:1", kind: "song", label: "Chorus", lines: [] },
    { key: "x:2", kind: "song", label: "Verse 2 (1/2)", lines: [] },
    { key: "x:3", kind: "song", label: "Verse 2 (2/2)", lines: [] },
    { key: "x:4", kind: "song", label: "Chorus", lines: [] },
    { key: "y:0", kind: "song", label: "Verse 1", lines: [] },
  ];

  beforeEach(() => store.getState().load(songSlides, [0, 5]));

  it("jumps to a verse of the current song only", () => {
    store.getState().goToVerse(2);
    expect(store.getState().index).toBe(2);
    store.getState().goToVerse(9);
    expect(store.getState().index).toBe(2);
  });

  it("jumps to the next chorus and wraps around", () => {
    store.getState().goToChorus();
    expect(store.getState().index).toBe(1);
    store.getState().goToChorus();
    expect(store.getState().index).toBe(4);
    store.getState().goToChorus();
    expect(store.getState().index).toBe(1);
  });

  it("jumps to the first and last slide of the current item", () => {
    store.getState().goTo(2);
    store.getState().lastOfItem();
    expect(store.getState().index).toBe(4);
    store.getState().firstOfItem();
    expect(store.getState().index).toBe(0);
  });
});

describe("timing and freeze", () => {
  it("records when a slide was shown", () => {
    let clock = 1000;
    const timed = createPresenterStore(() => clock);
    timed.getState().load(slides, itemStarts);
    clock = 5000;
    timed.getState().nextSlide();
    expect(timed.getState().shownAt).toBe(5000);
    clock = 9000;
    timed.getState().toggleScreen("black");
    timed.getState().load([...slides], itemStarts); // same slide still current
    expect(timed.getState().shownAt).toBe(5000);
  });

  it("toggles freeze", () => {
    store.getState().toggleFreeze();
    expect(store.getState().frozen).toBe(true);
    store.getState().toggleFreeze();
    expect(store.getState().frozen).toBe(false);
  });
});

describe("screen modes", () => {
  it("toggles black, white and logo, one at a time", () => {
    store.getState().toggleScreen("black");
    expect(store.getState().screen).toBe("black");
    store.getState().toggleScreen("white");
    expect(store.getState().screen).toBe("white");
    store.getState().toggleScreen("white");
    expect(store.getState().screen).toBe("normal");
  });

  it("returns to normal when the slide changes", () => {
    store.getState().toggleScreen("black");
    store.getState().nextSlide();
    expect(store.getState().screen).toBe("normal");
  });
});

describe("following music", () => {
  it("follows the music without clearing a black screen", () => {
    store.getState().toggleScreen("black");
    store.getState().followTo("a1");
    expect(store.getState()).toMatchObject({ index: 1, screen: "black" });
  });

  it("ignores a slide that is gone", () => {
    store.getState().goTo(1);
    store.getState().followTo("zz");
    expect(store.getState().index).toBe(1);
  });
});
