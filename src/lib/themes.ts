import type { ChurchProfile, FontKey, Playlist, PlaylistItem, Song, Theme } from "./types";

export const FONT_STACKS: Record<FontKey, string> = {
  sans: 'Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  rounded: '"Trebuchet MS", "Segoe UI", Verdana, sans-serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Segoe UI", sans-serif',
};

export const FONT_NAMES: Record<FontKey, string> = {
  sans: "Sans serif",
  serif: "Serif",
  rounded: "Rounded",
  condensed: "Condensed",
};

const base = (id: string, name: string, background: Partial<Theme["background"]>, text: Partial<Theme["text"]> = {}): Theme => ({
  id,
  name,
  builtIn: true,
  background: { type: "gradient", color: "#0f172a", color2: "#1e1b4b", angle: 135, overlay: 0.35, ...background },
  text: { font: "sans", color: "#ffffff", shadow: true, align: "center", uppercase: false, scale: 1, ...text },
  showLogo: true,
});

export const DEFAULT_THEME_ID = "builtin-midnight";

export const BUILTIN_THEMES: Theme[] = [
  base(DEFAULT_THEME_ID, "Midnight", { type: "gradient", color: "#0f172a", color2: "#312e81", angle: 135 }),
  base("builtin-black", "Plain black", { type: "solid", color: "#000000" }, { shadow: false }),
  base("builtin-sunrise", "Sunrise", { type: "gradient", color: "#7c2d12", color2: "#db2777", angle: 160 }),
  base("builtin-forest", "Forest", { type: "gradient", color: "#052e16", color2: "#115e59", angle: 120 }),
  base("builtin-ocean", "Ocean", { type: "gradient", color: "#082f49", color2: "#0e7490", angle: 180 }, { font: "serif" }),
  base("builtin-paper", "Paper (light)", { type: "solid", color: "#f8f5ee" }, { color: "#1c1917", shadow: false, font: "serif" }),
];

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
export function copyTheme(source: Theme, id: string, name = `${source.name} (copy)`): Theme {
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
