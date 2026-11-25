import { describe, expect, it } from "vitest";
import { backgroundCss, BUILTIN_THEMES, copyTheme, DEFAULT_THEME_ID, findTheme, resolveThemeId } from "./themes";
import type { Playlist, Song, Theme } from "./types";

const custom: Theme[] = [copyTheme(BUILTIN_THEMES[0], "mine", "Mine")];
const song = { id: "s", themeId: "builtin-forest" } as Song;
const playlist = { id: "p", name: "P", items: [], themeId: "builtin-sunrise" } as Playlist;
const church = { defaultThemeId: "builtin-ocean" };

describe("resolveThemeId", () => {
  it("prefers item, then song, then playlist, then church default", () => {
    const item = { kind: "song", id: "i", songId: "s", themeId: "mine" } as const;
    expect(resolveThemeId({ item, song, playlist, church }, custom)).toBe("mine");
    expect(resolveThemeId({ item: { ...item, themeId: undefined }, song, playlist, church }, custom)).toBe("builtin-forest");
    expect(resolveThemeId({ playlist, church }, custom)).toBe("builtin-sunrise");
    expect(resolveThemeId({ church }, custom)).toBe("builtin-ocean");
    expect(resolveThemeId({}, custom)).toBe(DEFAULT_THEME_ID);
  });

  it("skips themes that no longer exist", () => {
    const item = { kind: "blank", id: "i", themeId: "deleted" } as const;
    expect(resolveThemeId({ item, playlist }, custom)).toBe("builtin-sunrise");
  });
});

describe("findTheme", () => {
  it("falls back to the default theme", () => {
    expect(findTheme("nope", custom).id).toBe(DEFAULT_THEME_ID);
    expect(findTheme("mine", custom).name).toBe("Mine");
  });
});

describe("copyTheme", () => {
  it("makes an editable deep copy", () => {
    const copy = copyTheme(BUILTIN_THEMES[0], "x");
    copy.background.color = "#123456";
    expect(copy.builtIn).toBeUndefined();
    expect(BUILTIN_THEMES[0].background.color).not.toBe("#123456");
  });
});

describe("backgroundCss", () => {
  it("builds gradients and solid colours", () => {
    const t = copyTheme(BUILTIN_THEMES[0], "x");
    t.background = { ...t.background, type: "gradient", angle: 90, color: "#000", color2: "#fff" };
    expect(backgroundCss(t)).toBe("linear-gradient(90deg, #000, #fff)");
    t.background.type = "solid";
    expect(backgroundCss(t)).toBe("#000");
  });
});
