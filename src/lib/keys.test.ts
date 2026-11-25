import { describe, expect, it, vi } from "vitest";
import { actionForKey, runAction } from "./keys";
import { createPresenterStore } from "./presenter";
import type { ResolvedSlide } from "./types";

describe("actionForKey", () => {
  it("maps arrows, clicker keys, letters (any case) and digits", () => {
    expect(actionForKey("ArrowRight")).toBe("next");
    expect(actionForKey("PageUp")).toBe("prev");
    expect(actionForKey("B")).toBe("black");
    expect(actionForKey(".")).toBe("black");
    expect(actionForKey("3")).toBe("verse3");
    expect(actionForKey("0")).toBeNull();
    expect(actionForKey("x")).toBeNull();
  });
});

describe("runAction", () => {
  const slides: ResolvedSlide[] = [
    { key: "a:0", kind: "song", label: "Verse 1", lines: [] },
    { key: "a:1", kind: "song", label: "Verse 2", lines: [] },
    { key: "b:0", kind: "blank", label: "Blank", lines: [] },
  ];
  const handlers = { onStart: vi.fn(), onStop: vi.fn(), onHelp: vi.fn() };

  it("drives the presenter", () => {
    const store = createPresenterStore();
    store.getState().load(slides, [0, 2]);
    runAction("verse2", store, handlers);
    expect(store.getState().index).toBe(1);
    runAction("nextItem", store, handlers);
    expect(store.getState().index).toBe(2);
    runAction("freeze", store, handlers);
    expect(store.getState().frozen).toBe(true);
    runAction("logo", store, handlers);
    expect(store.getState().screen).toBe("logo");
  });

  it("calls the window handlers", () => {
    const store = createPresenterStore();
    runAction("start", store, handlers);
    runAction("help", store, handlers);
    expect(handlers.onStart).toHaveBeenCalledOnce();
    expect(handlers.onHelp).toHaveBeenCalledOnce();
  });
});
