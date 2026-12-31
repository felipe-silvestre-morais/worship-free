import { describe, expect, it } from "vitest";
import { highlightColor } from "./highlight";
import { BUILTIN_THEMES } from "./themes";
import type { Theme } from "./types";

const GOLD = "#ffc233";
const ORANGE = "#ff9d2e";
const CYAN = "#5cd6ff";
const BLUE = "#1d4ed8";
const theme = (id: string) => BUILTIN_THEMES.find((t) => t.id === `builtin-${id}`)!;
const withPicture = (color: string): Theme => ({ ...theme("paper"), background: { ...theme("paper").background, type: "image" }, text: { ...theme("paper").text, color } });

describe("highlightColor", () => {
  it("suits every built-in theme", () => {
    const special: Record<string, string> = { "builtin-navy": ORANGE, "builtin-bold": CYAN };
    const light = ["paper", "linen", "sky", "sage", "chalk", "blush"].map((id) => `builtin-${id}`);
    for (const t of BUILTIN_THEMES) expect([t.id, highlightColor(t)]).toEqual([t.id, special[t.id] ?? (light.includes(t.id) ? BLUE : GOLD)]);
  });

  it("uses the theme's own colour when it has one", () => {
    const own = theme("paper");
    expect(highlightColor({ ...own, text: { ...own.text, highlight: "#aa0000" } })).toBe("#aa0000");
  });

  it("counts a picture as dark behind light words, and light behind dark words", () => {
    expect(highlightColor(withPicture("#ffffff"))).toBe(GOLD);
    expect(highlightColor(withPicture("#111111"))).toBe(BLUE);
  });

  it.each(["#1d4ed8", "#2563eb", "#1e40af", "#0000ff"])("isn't the colour of a church's own blue words: %s on white", (color) => {
    const own = theme("paper");
    const chosen = highlightColor({ ...own, background: { ...own.background, color: "#ffffff" }, text: { ...own.text, color } });
    expect(chosen).toBe("#c2410c");
  });

  it("copes with a theme that lacks a colour", () => {
    const own = theme("midnight");
    const missing = undefined as unknown as string;
    expect(highlightColor({ ...own, background: { ...own.background, color2: missing } })).toMatch(/^#/);
    expect(highlightColor({ ...own, text: { ...own.text, color: missing } })).toMatch(/^#/);
  });

  it("copes with short and unreadable colours", () => {
    expect(highlightColor(withPicture("#fff"))).toBe(GOLD);
    expect(highlightColor(withPicture("white"))).toMatch(/^#/);
  });
});
