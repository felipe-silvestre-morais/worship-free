// The editing rules behind the on-slide text editor, apart from the page: a text box is a list of
// runs (see Span in richText.ts) with "\n" between lines, and a selection is two character
// positions in it. Giving a selection a look splits the runs at its ends and changes the ones
// inside. Keeping this separate from the page makes it easy to test.

import type { Span, SpanFont, SpanStyle } from "./richText";

/** What to change: a value sets it, `null` takes it away, and a missing key is left alone. */
export type StylePatch = { [K in keyof SpanStyle]?: SpanStyle[K] | null };

const KEYS = ["bold", "italic", "underline", "color", "size", "font"] as const;

const sameLook = (a: SpanStyle, b: SpanStyle) => KEYS.every((k) => a[k] === b[k]);

/** Joins neighbouring runs that look the same, and drops empty ones. */
export function tidy(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const s of spans) {
    if (s.text === "") continue;
    const prev = out[out.length - 1];
    if (prev && sameLook(prev, s)) prev.text += s.text;
    else out.push({ ...s });
  }
  return out;
}

const apply = (s: Span, patch: StylePatch): Span => {
  const next: Span = { ...s };
  for (const k of KEYS) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (v === null || v === undefined || v === false) delete next[k];
    else Object.assign(next, { [k]: v });
  }
  return next;
};

/** Runs in `[start, end)` have `patch` applied; the rest are untouched. */
export function applyStyle(spans: Span[], start: number, end: number, patch: StylePatch): Span[] {
  if (end <= start) return spans;
  const out: Span[] = [];
  let at = 0;
  for (const s of spans) {
    const from = at;
    const to = at + s.text.length;
    at = to;
    if (to <= start || from >= end) {
      out.push(s);
      continue;
    }
    const a = Math.max(start, from) - from;
    const b = Math.min(end, to) - from;
    if (a > 0) out.push({ ...s, text: s.text.slice(0, a) });
    // Line breaks carry no look of their own.
    const middle = s.text.slice(a, b);
    out.push(...middle.split(/(\n)/).filter(Boolean).map((piece) => (piece === "\n" ? { ...s, text: piece } : apply({ ...s, text: piece }, patch))));
    if (b < s.text.length) out.push({ ...s, text: s.text.slice(b) });
  }
  return tidy(out);
}

/** The text of `[start, end)`, run by run (line breaks left out). */
function covered(spans: Span[], start: number, end: number): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const s of spans) {
    const from = at;
    at += s.text.length;
    if (at <= start || from >= end) continue;
    const piece = s.text.slice(Math.max(start, from) - from, Math.min(end, at) - from).replace(/\n/g, "");
    if (piece) out.push({ ...s, text: piece });
  }
  return out;
}

/** A value shared by everything selected, nothing set, or "mixed" if they differ. */
type Shared<T> = T | undefined | "mixed";

export interface Look {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: Shared<string>;
  size: Shared<number>;
  font: Shared<SpanFont>;
}

function shared<T>(runs: Span[], get: (s: Span) => T | undefined): Shared<T> {
  if (runs.length === 0) return undefined;
  const first = get(runs[0]);
  return runs.every((r) => get(r) === first) ? first : "mixed";
}

/**
 * What the toolbar shows for a selection. A bare cursor shows the look of the letter before it
 * (or after it, at the start of a line), the way a word processor does.
 */
export function lookOf(spans: Span[], start: number, end: number): Look {
  let runs = covered(spans, start, end);
  if (end <= start) {
    const total = spans.reduce((n, s) => n + s.text.length, 0);
    const at = start > 0 ? start - 1 : 0;
    runs = covered(spans, at, Math.min(total, at + 1));
  }
  return {
    bold: runs.length > 0 && runs.every((r) => r.bold),
    italic: runs.length > 0 && runs.every((r) => r.italic),
    underline: runs.length > 0 && runs.every((r) => r.underline),
    color: shared(runs, (r) => r.color),
    size: shared(runs, (r) => r.size),
    font: shared(runs, (r) => r.font),
  };
}

/** Puts `text` at a position with the given look (used when a look was chosen before typing). */
export function insertAt(spans: Span[], index: number, text: string, style: SpanStyle): Span[] {
  const out: Span[] = [];
  let at = 0;
  let done = false;
  for (const s of spans) {
    const to = at + s.text.length;
    if (!done && index <= to && !(index === to && s.text === "" )) {
      const cut = index - at;
      if (cut > 0) out.push({ ...s, text: s.text.slice(0, cut) });
      out.push({ ...style, text });
      if (cut < s.text.length) out.push({ ...s, text: s.text.slice(cut) });
      done = true;
    } else out.push(s);
    at = to;
  }
  if (!done) out.push({ ...style, text });
  return tidy(out);
}

/** The character length of a list of runs. */
export const lengthOf = (spans: Span[]) => spans.reduce((n, s) => n + s.text.length, 0);

/** The look of the letter before a position (the one after it at the very start). */
export function styleBefore(spans: Span[], index: number): SpanStyle {
  const run = covered(spans, index > 0 ? index - 1 : 0, index > 0 ? index : 1)[0];
  if (!run) return {};
  const { text: _text, ...look } = run;
  return look;
}
