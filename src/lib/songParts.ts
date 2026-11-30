// Helpers for tagging song parts in the plain-text lyrics format (see songText.ts):
//   - tagBlockAt: a part chip clicked while the cursor is in a block of lyrics
//   - detectParts: the "Detect parts" button, for pasted lyrics
//   - pastedLyrics: keep the blank lines between stanzas when pasting from a web page

import { HEADER_LINE, defaultSequence, nextSectionHeader, parseSectionName, parseSongText, sectionName } from "./songText";
import type { SectionType } from "./types";

export interface LyricsEdit {
  text: string;
  /** Where the cursor goes afterwards. */
  caret: number;
}

const isBlank = (line: string) => line.trim() === "";
const isHeader = (line: string) => HEADER_LINE.test(line);
const offsetOfLine = (lines: string[], index: number) => lines.slice(0, index).reduce((n, l) => n + l.length + 1, 0);

function lineAt(lines: string[], offset: number): number {
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    if (offset <= start + lines[i].length) return i;
    start += lines[i].length + 1;
  }
  return lines.length - 1;
}

/** Insert a heading at `pos`, on a line of its own, with a blank line above it. */
export function insertHeaderAt(text: string, pos: number, type: SectionType): LyricsEdit {
  const before = text.slice(0, pos);
  const header = `${nextSectionHeader(before, type)}\n`;
  const prefix = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  return { text: before + prefix + header + text.slice(pos), caret: (before + prefix + header).length };
}

/**
 * After a heading of `type` was added or changed at line `from`, renumber the later headings of the
 * same type that now clash (so adding a verse above [Verse 2] turns it into [Verse 3]).
 * Gaps that were already there are left alone.
 */
function renumberAfter(lines: string[], from: number, type: SectionType) {
  let previous = 0;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(HEADER_LINE);
    const parsed = match ? parseSectionName(match[1]) : null;
    if (parsed?.type !== type) continue;
    const number = parsed.number ?? previous + 1;
    if (i > from && number <= previous) {
      previous += 1;
      lines[i] = `[${sectionName(type)} ${previous}]`;
    } else {
      previous = number;
    }
  }
}

/**
 * A part chip was clicked with the cursor at `caret`.
 * The block of lyrics around the cursor (lines up to a blank line or heading) gets a heading:
 * its heading is replaced if it has one, otherwise a new heading goes above it.
 * With the cursor on a blank line, the block below is used; below the last block, a heading is
 * added at the cursor for a new part.
 */
export function tagBlockAt(text: string, caret: number, type: SectionType): LyricsEdit {
  const lines = text.split("\n");
  let line = lineAt(lines, caret);

  if (isBlank(lines[line])) {
    let below = line + 1;
    while (below < lines.length && isBlank(lines[below])) below++;
    if (below >= lines.length) return insertHeaderAt(text, caret, type);
    line = below;
  }

  // The first line of the block: a heading right above it belongs to it.
  let start = line;
  while (!isHeader(lines[start]) && start > 0 && !isBlank(lines[start - 1])) start--;
  if (!isHeader(lines[start])) {
    // "[Verse 1]", blank line, lyrics: the heading still belongs to these lyrics.
    let above = start - 1;
    while (above >= 0 && isBlank(lines[above])) above--;
    if (above >= 0 && isHeader(lines[above])) start = above;
  }

  const startOffset = offsetOfLine(lines, start);
  const textAbove = lines.slice(0, start).join("\n");

  if (isHeader(lines[start])) {
    const old = lines[start];
    const parsed = parseSectionName(old.match(HEADER_LINE)![1]);
    if (parsed?.type === type) return { text, caret };
    const header = nextSectionHeader(textAbove, type);
    lines[start] = header;
    renumberAfter(lines, start, type);
    const delta = header.length - old.length;
    const headerEnd = startOffset + old.length;
    const next = caret > headerEnd ? caret + delta : Math.min(caret, startOffset + header.length);
    return { text: lines.join("\n"), caret: next };
  }

  const header = nextSectionHeader(textAbove, type);
  lines.splice(start, 0, header);
  renumberAfter(lines, start, type);
  return { text: lines.join("\n"), caret: caret >= startOffset ? caret + header.length + 1 : caret };
}

// ---------------------------------------------------------------------------------------------
// Detect parts

interface Heading {
  /** The heading as written, cleaned up: "Chorus", "Verse 2", "Refrão". */
  name: string;
  parsed: { type: SectionType; number?: number } | null;
  /** "Chorus x2" → 2. */
  repeat: number;
}

const REPEAT_MARK = /\s*\(?\s*(?:[x×]\s*(\d+)|(\d+)\s*[x×])\s*\)?\s*$/i;

/**
 * A heading line: "[Verse 1]", or the plain forms found in lyrics copied from the web:
 * "Chorus", "VERSE 2:", "(Bridge)", "Chorus x2", "*Refrain*", "V1".
 */
function headingOf(line: string): Heading | null {
  const bracketed = line.match(HEADER_LINE);
  let name = (bracketed ? bracketed[1] : line).trim();
  if (name === "" || (!bracketed && name.length > 30)) return null;

  let repeat = 1;
  const strip = () => (name = name.replace(/^[(*_#\s]+|[)*_:.\s]+$/g, ""));
  strip();
  const mark = name.match(REPEAT_MARK);
  if (mark && mark.index! > 0) {
    repeat = Math.max(1, Math.min(9, Number(mark[1] ?? mark[2])));
    name = name.slice(0, mark.index);
    strip();
  }

  const parsed = parseSectionName(name);
  if (!bracketed) {
    if (!parsed) return null;
    // "I", "O", "E" alone are words, not headings; "V1" is a heading.
    if (name.replace(/[\s\d-]/g, "").length < 2 && !/\d/.test(name)) return null;
    if (name === name.toUpperCase() && name !== name.toLowerCase())
      name = name.charAt(0) + name.slice(1).toLowerCase();
  }
  return { name, parsed, repeat };
}

/** Stanza text compared loosely: case, punctuation and spacing don't matter. */
const bodyKey = (lines: string[]) =>
  lines
    .join(" ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function trimLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) start++;
  while (end > start && isBlank(lines[end - 1])) end--;
  return lines.slice(start, end);
}

function splitStanzas(lines: string[]): string[][] {
  const stanzas: string[][] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (isBlank(line)) {
      if (current.length > 0) stanzas.push(current);
      current = [];
    } else current.push(line);
  }
  if (current.length > 0) stanzas.push(current);
  return stanzas;
}

interface Unit {
  heading?: Heading;
  /** For parts found without a heading. */
  type?: SectionType;
  lines: string[];
  removed?: boolean;
}

export interface DetectedParts {
  text: string;
  /** The order the parts were pasted in, when that differs from the usual order; else empty. */
  sequence: string[];
}

/**
 * Find the parts of a pasted song.
 *  - Plain heading lines ("Chorus", "VERSE 2:") become [headings].
 *  - Lyrics before the first heading are split into stanzas at blank lines.
 *  - A stanza that comes back again is the chorus; it is kept once, and the order it was pasted in
 *    becomes the sequence. A heading with no lyrics under it ("Chorus" again) repeats that part.
 *  - Stanzas that always come straight before the chorus are its pre-chorus; ones that only repeat
 *    after the last verse are the bridge. Everything else is a verse, numbered in order.
 * Lyrics under a heading already there stay as they are (a blank line there is a slide break).
 */
export function detectParts(text: string): DetectedParts {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  const preamble: string[] = [];
  const pieces: { heading: Heading; lines: string[] }[] = [];
  for (const line of lines) {
    const heading = headingOf(line);
    if (heading) pieces.push({ heading, lines: [] });
    else if (pieces.length > 0) pieces[pieces.length - 1].lines.push(line);
    else preamble.push(line);
  }

  const units: Unit[] = [];
  const occurrences: { unit: number; repeat: number }[] = [];
  const byBody = new Map<string, number>();
  const byName = new Map<string, number>();

  const nameKey = (h: Heading) =>
    h.parsed
      ? h.parsed.type === "verse" && h.parsed.number === undefined
        ? undefined
        : `${h.parsed.type}:${h.parsed.number ?? 1}`
      : h.name.toLowerCase();

  const add = (body: string[], heading?: Heading) => {
    const trimmed = trimLines(body);
    const key = bodyKey(trimmed);
    const name = heading && nameKey(heading);
    let unit = key !== "" ? byBody.get(key) : name !== undefined ? byName.get(name) : undefined;
    if (unit === undefined) {
      unit = units.push({ heading, lines: trimmed }) - 1;
      if (key !== "") byBody.set(key, unit);
    } else if (heading && !units[unit].heading) {
      units[unit].heading = heading;
    }
    if (name !== undefined && !byName.has(name)) byName.set(name, unit);
    occurrences.push({ unit, repeat: heading?.repeat ?? 1 });
  };

  for (const stanza of splitStanzas(preamble)) add(stanza);
  for (const piece of pieces) add(piece.lines, piece.heading);

  const count = (u: number) => occurrences.filter((o) => o.unit === u).length;
  const untagged = (u: number) => !units[u].heading && !units[u].removed;
  const positionsOf = (u: number) => occurrences.flatMap((o, i) => (o.unit === u ? [i] : []));

  // A chorus pasted as two stanzas: two repeated stanzas that always come together become one
  // part (with a slide break between them).
  for (let merged = true; merged; ) {
    merged = false;
    for (let g = 0; g < units.length && !merged; g++) {
      if (!untagged(g) || count(g) < 2) continue;
      const positions = positionsOf(g);
      const next = occurrences[positions[0] + 1]?.unit;
      if (next === undefined || next === g || !untagged(next) || count(next) !== count(g)) continue;
      if (!positions.every((p) => occurrences[p + 1]?.unit === next && occurrences[p].repeat === 1)) continue;
      units[g].lines = [...units[g].lines, "", ...units[next].lines];
      units[next].removed = true;
      for (const p of [...positions].reverse()) occurrences.splice(p + 1, 1);
      merged = true;
    }
  }

  // Name the parts found without a heading.
  const live = units.map((_, i) => i).filter((u) => !units[u].removed);
  const repeated = live.filter((u) => untagged(u) && count(u) >= 2);
  const chorus = repeated.reduce<number | undefined>((best, u) => (best === undefined || count(u) > count(best) ? u : best), undefined);
  const lastVerse = occurrences.reduce((last, o, i) => (untagged(o.unit) && count(o.unit) === 1 ? i : last), -1);
  for (const u of live) {
    if (!untagged(u)) continue;
    if (u === chorus) units[u].type = "chorus";
    else if (count(u) < 2) units[u].type = "verse";
    else if (chorus !== undefined && positionsOf(u).every((p) => occurrences[p + 1]?.unit === chorus)) units[u].type = "pre-chorus";
    else if (positionsOf(u).every((p) => p > lastVerse)) units[u].type = "bridge";
    else units[u].type = "chorus";
  }

  // Write the parts out once each, in the order they first appear.
  let out = "";
  for (const u of live) {
    const { heading, type, lines: body } = units[u];
    const header = heading ? `[${heading.name}]` : nextSectionHeader(out, type!);
    out += `${out === "" ? "" : "\n\n"}${header}${body.length > 0 ? `\n${body.join("\n")}` : ""}`;
  }

  const { sections } = parseSongText(out);
  let sequence: string[] = [];
  if (sections.length === live.length) {
    const ids = new Map(live.map((u, i) => [u, sections[i].id]));
    sequence = occurrences.flatMap((o) => Array<string>(o.repeat).fill(ids.get(o.unit)!));
    const same = (a: string[]) => a.length === sequence.length && a.every((id, i) => id === sequence[i]);
    if (same(sections.map((s) => s.id)) || same(defaultSequence(sections))) sequence = [];
  }
  return { text: out, sequence };
}

// ---------------------------------------------------------------------------------------------
// Pasting

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  mdash: "—",
  ndash: "–",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

const BLOCK_TAGS = /^(div|li|ul|ol|h[1-6]|blockquote|pre|tr|table|section|article|header|footer|dd|dt|dl)$/i;

/**
 * Turn copied HTML into lyrics: each <p> is a stanza (blank line between), <br> and other blocks
 * end a line, an empty block is a blank line.
 */
export function htmlToLyrics(html: string): string {
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|head|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  let out = "";
  let breaks = 0; // newlines owed before the next text
  for (const part of clean.split(/(<[^>]*>)/)) {
    if (part.startsWith("<")) {
      const tag = part.match(/^<\/?\s*([a-z0-9]+)/i)?.[1];
      if (!tag) continue;
      if (/^br$/i.test(tag)) breaks += 1;
      else if (/^p$/i.test(tag)) breaks = Math.max(breaks, 2);
      else if (BLOCK_TAGS.test(tag)) breaks = Math.max(breaks, 1);
      continue;
    }
    const text = decodeEntities(part.replace(/[ \t\r\n]+/g, " "));
    if (text.trim() === "") {
      if (breaks === 0 && out !== "") out += " ";
      continue;
    }
    if (out !== "") out += "\n".repeat(breaks);
    breaks = 0;
    out += text;
  }
  return out
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const stanzaBreaks = (text: string) => (text.match(/\n[^\S\n]*\n/g) ?? []).length;
const letters = (text: string) => text.replace(/\s/g, "").length;

/**
 * The text to paste into the lyrics box. Some pages copy as plain text without the blank lines
 * between stanzas; when the copied HTML still has them, use that instead.
 */
export function pastedLyrics(plain: string, html: string | undefined): string {
  const text = plain.replace(/\r\n?/g, "\n").replace(/[^\S\n]+$/gm, "");
  if (!html) return text;
  const fromHtml = htmlToLyrics(html);
  const sameWords = Math.abs(letters(fromHtml) - letters(text)) <= Math.max(3, letters(text) * 0.05);
  return sameWords && stanzaBreaks(fromHtml) > stanzaBreaks(text) ? fromHtml : text;
}
