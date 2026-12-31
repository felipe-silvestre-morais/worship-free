import { splitLyrics } from "./slides";

/**
 * Will a song slide be readable from the back of the room?
 *
 * How lyrics are sized (SlideView `FitText` + RichSlides `Fit`), for a 16:9 slide of height H:
 * - the text box sits inside 6% padding (of the width) on every side, so it is
 *   0.787 H tall and 1.564 H wide;
 * - the font starts at 0.16 × box height ≈ 0.126 H and is shrunk until the text fits;
 * - lines are `leading-tight` (1.25 em) and a line too wide for the box wraps onto another row,
 *   so long lines cost height too.
 *
 * We call text readable while the font stays at or above 8% of the screen height (MIN_FONT):
 * about 86 px on a 1080p screen, roughly the 1/12-of-screen-height size that projection
 * guides give as the smallest the back rows can sing from. At that size, with an average
 * semibold glyph about 0.5 em wide:
 * - rows that fit: 0.787 / (1.25 × 0.08) = 7.9 → ROWS_PER_SLIDE = 7
 * - characters per row: 1.564 / (0.5 × 0.08) = 39 → CHARS_PER_ROW = 39
 * which matches the usual guidance of about 4–6 lines of 30–40 characters, with one row to spare.
 *
 * A slide is crowded when its lines, wrapped at CHARS_PER_ROW, need more than ROWS_PER_SLIDE
 * rows: then the app has to shrink the words below MIN_FONT to fit them.
 */
export const MIN_FONT = 0.08;
export const ROWS_PER_SLIDE = 7;
export const CHARS_PER_ROW = 39;

/** Song slides with more lines than this are split automatically (by `splitLyrics`). */
export const LINES_PER_SLIDE = 8;

/** Rows a line takes when wrapped between words at `width` characters (a long word takes its own rows). */
export function wrappedRows(line: string, width = CHARS_PER_ROW): number {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  let rows = 1;
  let used = 0;
  for (const word of words) {
    const len = [...word].length;
    if (used === 0) {
      rows += Math.ceil(len / width) - 1;
      used = len % width || width;
    } else if (used + 1 + len <= width) {
      used += 1 + len;
    } else {
      rows += Math.ceil(len / width);
      used = len % width || width;
    }
  }
  return rows;
}

/** Rows the lines of one slide take on screen at the smallest readable size. */
export function slideRows(lines: string[]): number {
  return lines.reduce((sum, line) => sum + wrappedRows(line), 0);
}

/** True when one slide holds so much text that it must be shrunk below a readable size. */
export function isCrowded(lines: string[]): boolean {
  return slideRows(lines) > ROWS_PER_SLIDE;
}

/** The slides of one song part (split as the app splits them) that are too full to read. */
export function crowdedSlides(lyrics: string): { page: number; pages: number; rows: number }[] {
  const pages = splitLyrics(lyrics, { maxLines: LINES_PER_SLIDE });
  return pages.flatMap((lines, page) => (isCrowded(lines) ? [{ page, pages: pages.length, rows: slideRows(lines) }] : []));
}
