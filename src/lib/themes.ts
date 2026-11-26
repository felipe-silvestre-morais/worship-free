import { t, tk, tMaybe, type MessageKey } from "../i18n/core";
import type { ChurchProfile, FontKey, Playlist, PlaylistItem, Song, Theme } from "./types";

export const FONT_STACKS: Record<FontKey, string> = {
  sans: 'Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  rounded: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Segoe UI", sans-serif',
};

const FONT_KEYS: Record<FontKey, MessageKey> = {
  sans: "font.sans",
  serif: "font.serif",
  rounded: "font.rounded",
  condensed: "font.condensed",
};
export const FONTS = Object.keys(FONT_KEYS) as FontKey[];
/** A font's name in the app's language. */
export const fontName = (font: FontKey): string => tk(FONT_KEYS[font]);

const base = (id: string, name: string, background: Partial<Theme["background"]>, text: Partial<Theme["text"]> = {}): Theme => ({
  id,
  name,
  builtIn: true,
  background: { type: "gradient", color: "#0f172a", color2: "#1e1b4b", angle: 135, overlay: 0.35, ...background },
  text: { font: "sans", color: "#ffffff", shadow: true, align: "center", uppercase: false, scale: 1, ...text },
  showLogo: true,
});

export const DEFAULT_THEME_ID = "builtin-paper";
/** The default before Paper (light) took its place. */
export const OLD_DEFAULT_THEME_ID = "builtin-midnight";

const light = (text: Partial<Theme["text"]> = {}): Partial<Theme["text"]> => ({ shadow: false, ...text });

export const BUILTIN_THEMES: Theme[] = [
  // Light: easy to read in a bright room, and kind to tired eyes.
  base(DEFAULT_THEME_ID, "Paper (light)", { type: "solid", color: "#f8f5ee" }, light({ color: "#1c1917", font: "serif" })),
  base("builtin-linen", "Linen (light)", { type: "gradient", color: "#fbf7f0", color2: "#efe4d2", angle: 160 }, light({ color: "#3b2a1a" })),
  base("builtin-sky", "Morning sky (light)", { type: "gradient", color: "#f3f8fd", color2: "#cfe3f5", angle: 180 }, light({ color: "#12324f" })),
  base("builtin-sage", "Sage (light)", { type: "gradient", color: "#f4f7f1", color2: "#d9e5d3", angle: 150 }, light({ color: "#1f3324", font: "serif" })),
  base("builtin-chalk", "Chalk (light)", { type: "solid", color: "#eef0f2" }, light({ color: "#22272e", font: "rounded" })),
  base("builtin-blush", "Blush (light)", { type: "gradient", color: "#fdf6f4", color2: "#f3dcd6", angle: 135 }, light({ color: "#4a2028", font: "serif" })),
  // Dark: lyrics stand out on a projector in a dim room.
  base(OLD_DEFAULT_THEME_ID, "Midnight", { type: "gradient", color: "#0f172a", color2: "#312e81", angle: 135 }),
  base("builtin-black", "Plain black", { type: "solid", color: "#000000" }, { shadow: false }),
  base("builtin-charcoal", "Charcoal", { type: "gradient", color: "#1f2326", color2: "#3a4046", angle: 160 }),
  base("builtin-navy", "Navy and gold", { type: "solid", color: "#13233f" }, { color: "#f6e7c1", shadow: false, font: "serif" }),
  base("builtin-royal", "Royal", { type: "gradient", color: "#1e0b36", color2: "#5b2a86", angle: 145 }, { font: "serif" }),
  base("builtin-sunrise", "Sunrise", { type: "gradient", color: "#7c2d12", color2: "#db2777", angle: 160 }),
  base("builtin-ember", "Ember", { type: "gradient", color: "#2a0f08", color2: "#9a3412", angle: 200 }),
  base("builtin-dusk", "Dusk", { type: "gradient", color: "#1b1d4a", color2: "#a0446b", angle: 170 }),
  base("builtin-forest", "Forest", { type: "gradient", color: "#052e16", color2: "#115e59", angle: 120 }),
  base("builtin-olive", "Olive grove", { type: "gradient", color: "#23261a", color2: "#55603a", angle: 150 }, { color: "#f4f1e4", font: "serif" }),
  base("builtin-ocean", "Ocean", { type: "gradient", color: "#082f49", color2: "#0e7490", angle: 180 }, { font: "serif" }),
  base("builtin-bold", "Bold capitals", { type: "solid", color: "#111111" }, { color: "#ffd84d", shadow: false, font: "condensed", uppercase: true }),
];

/** A theme's name: built-in themes are named in the app's language, the church's own as typed. */
export function themeName(theme: Theme): string {
  if (!theme.builtIn) return theme.name;
  return tMaybe(`theme.${theme.id.replace(/^builtin-/, "")}`) ?? theme.name;
}

export function allThemes(custom: Theme[]): Theme[] {
  return [...BUILTIN_THEMES, ...custom];
}

/** The theme with this id, or the default theme if it doesn't exist (e.g. it was deleted). */
export function findTheme(id: string | undefined, custom: Theme[]): Theme {
  const themes = allThemes(custom);
  return themes.find((t) => t.id === id) ?? themes.find((t) => t.id === DEFAULT_THEME_ID)!;
}

/**
 * Which theme a playlist item uses. Most specific wins:
 * item override → song's theme → playlist theme → church default → built-in default.
 * Ids that no longer exist are skipped.
 */
export function resolveThemeId(
  ctx: { item?: PlaylistItem; song?: Song; playlist?: Playlist; church?: Pick<ChurchProfile, "defaultThemeId"> },
  custom: Theme[],
): string {
  const exists = new Set(allThemes(custom).map((t) => t.id));
  const candidates = [ctx.item?.themeId, ctx.song?.themeId, ctx.playlist?.themeId, ctx.church?.defaultThemeId];
  return candidates.find((id): id is string => !!id && exists.has(id)) ?? DEFAULT_THEME_ID;
}

/** A new editable theme based on an existing one. */
export function copyTheme(source: Theme, id: string, name = t("common.copyOf", { name: themeName(source) })): Theme {
  return {
    ...source,
    id,
    name,
    builtIn: undefined,
    background: { ...source.background },
    text: { ...source.text },
  };
}

/** CSS background for solid and gradient themes (images and videos are separate elements). */
export function backgroundCss(theme: Theme): string {
  const bg = theme.background;
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.color}, ${bg.color2})`;
  return bg.color;
}
