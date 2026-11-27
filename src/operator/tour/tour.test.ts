import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAPTERS, chapterStart, STEPS, stepsIn } from "./steps";
import { tourSeen, useTour } from "./tourStore";

const operatorDir = join(__dirname, "..");
const source = readdirSync(operatorDir)
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => readFileSync(join(operatorDir, f), "utf8"))
  .join("\n");

describe("tour steps", () => {
  it("every step points at an element that is marked in the app", () => {
    for (const step of STEPS) {
      if (!step.target) continue;
      expect(source, `${step.id} → data-tour="${step.target}"`).toContain(`data-tour="${step.target}"`);
    }
  });

  it("starts with a welcome, ends with a finish, and keeps each chapter's steps together", () => {
    expect(STEPS[0].hero).toBe(true);
    expect(STEPS[STEPS.length - 1].hero).toBe(true);
    for (const chapter of CHAPTERS) {
      const start = chapterStart(chapter.id);
      expect(start).toBeGreaterThan(0);
      const inChapter = STEPS.slice(start, start + stepsIn(chapter.id));
      expect(inChapter.every((s) => s.chapter === chapter.id)).toBe(true);
    }
  });

  it("has unique step ids", () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  });
});

describe("tour store", () => {
  beforeEach(() => {
    // Tests run without a browser: a tiny stand-in for localStorage.
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
      removeItem: (k: string) => void saved.delete(k),
    });
    useTour.setState({ active: false, index: 0, reached: 0, menu: false });
  });

  it("walks forward and back, and remembers how far it got", () => {
    useTour.getState().start();
    useTour.getState().next();
    useTour.getState().next();
    useTour.getState().back();
    expect(useTour.getState().index).toBe(1);
    expect(useTour.getState().reached).toBe(2);
  });

  it("never goes before the first step", () => {
    useTour.getState().start();
    useTour.getState().back();
    expect(useTour.getState().index).toBe(0);
  });

  it("closing from the last step with Next ends the tour and marks it seen", () => {
    expect(tourSeen()).toBe(false);
    useTour.getState().start(STEPS.length - 1);
    useTour.getState().next();
    expect(useTour.getState().active).toBe(false);
    expect(tourSeen()).toBe(true);
  });

  it("skipping also marks it seen, so it does not start by itself again", () => {
    useTour.getState().start();
    useTour.getState().close();
    expect(tourSeen()).toBe(true);
  });

  it("jumps to a chapter from the menu", () => {
    useTour.getState().start();
    useTour.getState().toggleMenu(true);
    useTour.getState().goTo(chapterStart("present"));
    expect(useTour.getState().menu).toBe(false);
    expect(STEPS[useTour.getState().index].chapter).toBe("present");
  });
});
