// The colour words take as they are sung. It must be readable on the theme's background, and easy to
// tell from the words still to come, also for people who are colour-blind.

import type { Theme } from "./types";

type Rgb = [number, number, number];

/** Tried in this order: gold, orange and light blue (for dark backgrounds), blue and deep orange (for light ones). */
const COLORS = ["#ffc233", "#ff9d2e", "#5cd6ff", "#1d4ed8", "#c2410c"];
const MIN_CONTRAST = 2.7;
/** Distance from the plain words, in OKLab. */
const MIN_DIFFERENCE = 0.14;

/** What each kind of eye sees (Machado and others, 2009): normal, and no red, green or blue cones. */
const EYES = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
];

/** Linear light, 0 to 1. A colour we can't read, or that a damaged theme lacks, counts as white. */
function light(color: string | undefined): Rgb {
  const hex = color?.match?.(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1] ?? "ffffff";
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  return [0, 2, 4].map((i) => {
    const c = Number.parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
}

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function contrast(a: Rgb, b: Rgb): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

function oklab(color: Rgb): Rgb {
  const [r, g, b] = color.map((c) => Math.max(0, c));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How different two colours look to the eye that sees the least difference. */
function difference(a: Rgb, b: Rgb): number {
  return Math.min(
    ...EYES.map((eye) => {
      const [x, y] = [a, b].map((c) => oklab([0, 3, 6].map((i) => eye[i] * c[0] + eye[i + 1] * c[1] + eye[i + 2] * c[2]) as Rgb));
      return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    }),
  );
}

export function highlightColor({ background, text }: Theme): string {
  if (text.highlight) return text.highlight;
  const words = light(text.color);
  // A picture can be any colour: whoever chose the text colour chose it to stand out.
  const behind =
    background.type === "solid" ? [background.color] : background.type === "gradient" ? [background.color, background.color2] : [luminance(words) > 0.18 ? "#000000" : "#ffffff"];
  const rated = COLORS.map((color) => ({
    color,
    contrast: Math.min(...behind.map((b) => contrast(light(color), light(b)))),
    different: difference(light(color), words) >= MIN_DIFFERENCE,
  }));
  // Never the colour of the words themselves, even if nothing is easy to read.
  const different = rated.filter((c) => c.different);
  const usable = different.length > 0 ? different : rated;
  return (usable.find((c) => c.contrast >= MIN_CONTRAST) ?? usable.reduce((best, c) => (c.contrast > best.contrast ? c : best))).color;
}
