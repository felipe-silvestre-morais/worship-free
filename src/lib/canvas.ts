import { t, type MessageKey } from "../i18n/core";
// Canvas slides: helpers shared by the editor and the slide builder.
// All positions are percentages of the slide (see CanvasBase in types.ts).

import { richToPlain } from "./richText";
import type { CanvasElement, CanvasImage, CanvasShape, CanvasText, TextSlideItem } from "./types";
import { DEFAULT_TEXT_LAYOUT } from "./types";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Distance from the slide edges that the align buttons and snapping respect. */
export const SAFE_MARGIN = 5;
/** Smallest box, in % of the slide. */
export const MIN_SIZE = 2;

export const newId = () => crypto.randomUUID();

export function textBox(changes: Partial<CanvasText> = {}): CanvasText {
  return {
    id: newId(),
    type: "text",
    text: t("canvas.typeHere"),
    size: 6,
    align: "center",
    valign: "middle",
    bold: false,
    italic: false,
    x: 15,
    y: 38,
    w: 70,
    h: 24,
    ...changes,
  };
}

export function imageBox(changes: Partial<CanvasImage> = {}): CanvasImage {
  return { id: newId(), type: "image", mediaId: "", fit: "cover", radius: 0, x: 30, y: 25, w: 40, h: 50, ...changes };
}

export function shapeBox(shape: CanvasShape["shape"], changes: Partial<CanvasShape> = {}): CanvasShape {
  const square = shape === "ellipse" ? { w: 18, h: 32 } : { w: 30, h: 30 };
  return { id: newId(), type: "shape", shape, fill: "#e0a526", radius: 0, x: 50 - square.w / 2, y: 50 - square.h / 2, ...square, ...changes };
}

/** Starting points offered in the editor. */
export const LAYOUTS: { id: string; name: MessageKey; make: () => CanvasElement[] }[] = [
  {
    id: "title-text",
    name: "layout.titleText",
    make: () => [
      textBox({ text: t("form.title"), size: 10, bold: true, align: "left", valign: "bottom", x: 7, y: 7, w: 86, h: 20 }),
      textBox({ text: t("layout.yourText"), size: 5.5, align: "left", valign: "top", x: 7, y: 31, w: 86, h: 60 }),
    ],
  },
  {
    id: "big-title",
    name: "layout.bigTitle",
    make: () => [
      textBox({ text: t("slide.welcome"), size: 15, bold: true, x: 8, y: 28, w: 84, h: 26 }),
      textBox({ text: t("layout.glad"), size: 5.5, x: 15, y: 56, w: 70, h: 12 }),
    ],
  },
  {
    id: "picture-text",
    name: "layout.pictureText",
    make: () => [
      imageBox({ x: 0, y: 0, w: 46, h: 100 }),
      textBox({ text: t("form.title"), size: 9, bold: true, align: "left", valign: "bottom", x: 52, y: 10, w: 42, h: 24 }),
      textBox({ text: t("layout.aboutPicture"), size: 5, align: "left", valign: "top", x: 52, y: 38, w: 42, h: 50 }),
    ],
  },
  {
    id: "quote",
    name: "layout.quote",
    make: () => [
      textBox({
        text: `*${t("layout.quoteText")}*`,
        size: 8,
        x: 10,
        y: 26,
        w: 80,
        h: 36,
        fill: "#000000",
        fillOpacity: 0.45,
        radius: 3,
      }),
      textBox({ text: t("layout.quoteRef"), size: 4.5, x: 25, y: 66, w: 50, h: 9 }),
    ],
  },
  { id: "blank", name: "layout.empty", make: () => [] },
];

/** Plain text of all the text boxes, used to name the slide and to search. */
export function canvasText(elements: CanvasElement[]): string {
  return elements
    .filter((e): e is CanvasText => e.type === "text")
    .map((e) => richToPlain(e.text).trim())
    .filter(Boolean)
    .join("\n");
}

/** Turn a text slide made before the canvas editor into canvas boxes that look about the same. */
export function legacyToCanvas(item: TextSlideItem): CanvasElement[] {
  const layout = { ...DEFAULT_TEXT_LAYOUT, ...item.layout };
  const out: CanvasElement[] = [];
  let area: Rect = { x: 6, y: 6, w: 88, h: 88 };

  if (layout.imageId) {
    const image = { mediaId: layout.imageId, name: layout.imageName, fit: layout.imageFit };
    if (layout.imagePosition === "left") {
      out.push(imageBox({ ...image, x: 0, y: 0, w: 44, h: 100 }));
      area = { x: 49, y: 6, w: 45, h: 88 };
    } else if (layout.imagePosition === "right") {
      out.push(imageBox({ ...image, x: 56, y: 0, w: 44, h: 100 }));
      area = { x: 6, y: 6, w: 45, h: 88 };
    } else if (layout.imagePosition === "top") {
      out.push(imageBox({ ...image, x: 0, y: 0, w: 100, h: 46 }));
      area = { x: 6, y: 50, w: 88, h: 44 };
    } else {
      out.push(imageBox({ ...image, x: 0, y: 0, w: 100, h: 100 }));
      if (layout.imageDim > 0) out.push(shapeBox("rect", { x: 0, y: 0, w: 100, h: 100, fill: "#000000", opacity: layout.imageDim }));
    }
  }

  const common = { align: layout.align, fill: layout.panel ? "#000000" : undefined, fillOpacity: layout.panel ? 0.5 : undefined };
  const body = item.body
    .split(/\r?\n/)
    .filter((l) => !/^\s*-{3,}\s*$/.test(l))
    .join("\n")
    .trim();
  const titleH = item.title ? Math.min(22, area.h * 0.3) : 0;
  if (item.title)
    out.push(textBox({ ...common, text: item.title, size: 8 * layout.scale, bold: true, valign: "bottom", x: area.x, y: area.y, w: area.w, h: titleH }));
  if (body)
    out.push(
      textBox({
        ...common,
        text: body,
        size: 5.5 * layout.scale,
        valign: item.title ? "top" : layout.valign,
        x: area.x,
        y: area.y + titleH + (item.title ? 3 : 0),
        w: area.w,
        h: area.h - titleH - (item.title ? 3 : 0),
      }),
    );
  return out;
}

// ---------------------------------------------------------------------------
// Snapping and resizing
// ---------------------------------------------------------------------------

/** Guide lines to draw while dragging: x positions (vertical lines) and y positions. */
export interface Guides {
  v: number[];
  h: number[];
}
export const NO_GUIDES: Guides = { v: [], h: [] };

const SLIDE_LINES = [0, SAFE_MARGIN, 50, 100 - SAFE_MARGIN, 100];

function xLines(others: Rect[]): number[] {
  return [...SLIDE_LINES, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
}
function yLines(others: Rect[]): number[] {
  return [...SLIDE_LINES, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
}

/** The smallest shift (within `threshold`) that lines one of `edges` up with one of `lines`. */
function nearest(edges: number[], lines: number[], threshold: number): { shift: number; line: number } | null {
  let best: { shift: number; line: number } | null = null;
  for (const edge of edges)
    for (const line of lines) {
      const shift = line - edge;
      if (Math.abs(shift) <= threshold && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, line };
    }
  return best;
}

/** Snap a moved box so its edges or centre line up with the slide or other boxes. */
export function snapMove(box: Rect, others: Rect[], threshold = 1.2): { x: number; y: number; guides: Guides } {
  const sx = nearest([box.x, box.x + box.w / 2, box.x + box.w], xLines(others), threshold);
  const sy = nearest([box.y, box.y + box.h / 2, box.y + box.h], yLines(others), threshold);
  return {
    x: box.x + (sx?.shift ?? 0),
    y: box.y + (sy?.shift ?? 0),
    guides: { v: sx ? [sx.line] : [], h: sy ? [sy.line] : [] },
  };
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/**
 * Resize `start` by dragging `handle` by (dx, dy). The edges being dragged snap to the slide and
 * to `others` (when given). With `keepAspect`, corner handles keep the box's proportions.
 */
export function resizeRect(
  start: Rect,
  handle: Handle,
  dx: number,
  dy: number,
  options: { keepAspect?: boolean; others?: Rect[]; threshold?: number } = {},
): { rect: Rect; guides: Guides } {
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");
  let left = start.x + (west ? dx : 0);
  let right = start.x + start.w + (east ? dx : 0);
  let top = start.y + (north ? dy : 0);
  let bottom = start.y + start.h + (south ? dy : 0);
  const guides: Guides = { v: [], h: [] };

  if (options.others) {
    const t = options.threshold ?? 1.2;
    const snapX = nearest([west ? left : right], xLines(options.others), t);
    if (snapX && (west || east)) {
      if (west) left += snapX.shift;
      else right += snapX.shift;
      guides.v.push(snapX.line);
    }
    const snapY = nearest([north ? top : bottom], yLines(options.others), t);
    if (snapY && (north || south)) {
      if (north) top += snapY.shift;
      else bottom += snapY.shift;
      guides.h.push(snapY.line);
    }
  }

  if (right - left < MIN_SIZE) {
    if (west) left = right - MIN_SIZE;
    else right = left + MIN_SIZE;
  }
  if (bottom - top < MIN_SIZE) {
    if (north) top = bottom - MIN_SIZE;
    else bottom = top + MIN_SIZE;
  }

  if (options.keepAspect && (west || east) && (north || south) && start.h > 0) {
    const ratio = start.w / start.h;
    let w = right - left;
    let h = bottom - top;
    if (w / h > ratio) w = h * ratio;
    else h = w / ratio;
    if (west) left = right - w;
    else right = left + w;
    if (north) top = bottom - h;
    else bottom = top + h;
    guides.v = [];
    guides.h = [];
  }

  return { rect: { x: left, y: top, w: right - left, h: bottom - top }, guides };
}

/** Change the stacking order: later elements are drawn on top. */
export function moveLayer(elements: CanvasElement[], id: string, to: "front" | "back" | "forward" | "backward"): CanvasElement[] {
  const i = elements.findIndex((e) => e.id === id);
  if (i < 0) return elements;
  const rest = elements.filter((e) => e.id !== id);
  const target = to === "front" ? rest.length : to === "back" ? 0 : to === "forward" ? Math.min(i + 1, rest.length) : Math.max(i - 1, 0);
  rest.splice(target, 0, elements[i]);
  return rest;
}

/** "#rrggbb" + opacity → "rgba(…)". Anything else is returned unchanged. */
export function withAlpha(hex: string, alpha = 1): string {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
