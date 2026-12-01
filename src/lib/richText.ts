// A very small formatting language for text slides, close to what people type in a chat app:
//
//   # Heading
//   A paragraph. Lines next to each other stay in the same paragraph,
//   on separate lines. **Bold** and *italic* work inside a line, and so do {u}underline{/u},
//   {c=#e11d48}colour{/c}, {s=1.5}size{/s} and {f=serif}font{/f} (see "Inside a line" below).
//
//   - A bullet
//   - Another bullet
//
//   ---            (a line with only dashes starts a new slide)

/** The fonts a piece of text can ask for (the same four as a whole text box). */
export type SpanFont = "sans" | "serif" | "rounded" | "condensed";
const SPAN_FONTS: readonly string[] = ["sans", "serif", "rounded", "condensed"];

/** One run of text with the same look. Every field but `text` is left out when it isn't set. */
export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** "#rrggbb" (or #rgb). Undefined = the box's colour. */
  color?: string;
  /** Multiplier on the box's font size, e.g. 1.5. Undefined = 1. */
  size?: number;
  /** Undefined = the box's font. */
  font?: SpanFont;
}

export type SpanStyle = Omit<Span, "text">;

export type Block =
  | { type: "heading"; spans: Span[] }
  | { type: "paragraph"; lines: Span[][] }
  | { type: "bullets"; items: Span[][] };

const PAGE_BREAK = /^\s*-{3,}\s*$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const HEADING = /^\s*#{1,3}\s+(.*)$/;
/** The "# " or "- " that starts a heading or bullet line. */
const LINE_PREFIX = /^\s*(?:#{1,3}|[-*•])\s+/;

/** Split a body into slides at lines that are only "---". Empty slides are dropped. */
export function splitPages(body: string): string[] {
  const pages: string[][] = [[]];
  for (const line of body.split(/\r?\n/)) {
    if (PAGE_BREAK.test(line)) pages.push([]);
    else pages[pages.length - 1].push(line);
  }
  const result = pages.map((p) => p.join("\n").trim()).filter((p) => p !== "");
  return result.length > 0 ? result : [""];
}

// ---------------------------------------------------------------------------
// Inside a line
//
//   **bold**   *italic*   _italic_          (the original markers)
//   {u}underlined{/u}   {c=#e11d48}coloured{/c}   {s=1.5}bigger{/s}   {f=serif}other font{/f}
//
// The markers can be combined and nested. A backslash makes a marker an ordinary character:
// \*  \_  \{  \}  \\ . A marker with nothing to close it is just text.
// ---------------------------------------------------------------------------

const ESCAPABLE = "\\*_{}";
/** Escaped characters are swapped for these (private-use) ones while a line is read. */
const PLACEHOLDER = 0xe000;
const PLACEHOLDERS = new RegExp(`[${String.fromCharCode(PLACEHOLDER)}-${String.fromCharCode(PLACEHOLDER + ESCAPABLE.length - 1)}]`, "g");
const protect = (text: string) => text.replace(/\\([\\*_{}])/g, (_, c: string) => String.fromCharCode(PLACEHOLDER + ESCAPABLE.indexOf(c)));
const restore = (text: string) => text.replace(PLACEHOLDERS, (c) => ESCAPABLE[c.charCodeAt(0) - PLACEHOLDER]);

/** Escape the characters that would otherwise be read as markers. */
export function escapeInline(text: string): string {
  return text.replace(/[\\*_{}]/g, "\\$&");
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

interface Open {
  kind: "b" | "i" | "u" | "c" | "s" | "f";
  value?: string | number;
  /** For **bold** and *italic*: the characters that open and close it. */
  marker?: string;
}
interface Tag {
  open?: Open;
  closes?: Open["kind"];
}

/** Reads `{u}`, `{c=#fff}`, `{/c}`… into what it opens or closes, or undefined if it isn't one. */
function readTag(close: boolean, name: string, value: string | undefined): Tag | undefined {
  const kind = name as Open["kind"];
  if (close) return value === undefined ? { closes: kind } : undefined;
  if (kind === "u") return value === undefined ? { open: { kind } } : undefined;
  if (value === undefined) return undefined;
  if (kind === "c") return HEX.test(value) ? { open: { kind, value: value.toLowerCase() } } : undefined;
  if (kind === "f") return SPAN_FONTS.includes(value) ? { open: { kind, value } } : undefined;
  if (kind === "s") {
    const n = Number(value);
    return /^\d*\.?\d+$/.test(value) && n >= 0.2 && n <= 8 ? { open: { kind, value: n } } : undefined;
  }
  return undefined;
}

interface Token {
  raw: string;
  tag?: Tag;
  marker?: string;
}

const sameStyle = (a: SpanStyle, b: SpanStyle) =>
  a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.color === b.color && a.size === b.size && a.font === b.font;

function lastIndex<T>(list: T[], test: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i])) return i;
  return -1;
}

/** Text with **bold**, *italic*, and the {u} {c=…} {s=…} {f=…} markers, as runs of text. */
export function parseInline(input: string): Span[] {
  const text = protect(input);
  const pattern = /\{(\/?)(u|c|s|f)(?:=([^{}]*))?\}|\*\*|\*|_/g;
  const tokens: (Token | string)[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) tokens.push(text.slice(last, m.index));
    if (m[2]) {
      const tag = readTag(m[1] === "/", m[2], m[3]);
      tokens.push(tag ? { raw: m[0], tag } : m[0]);
    } else tokens.push({ raw: m[0], marker: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push(text.slice(last));

  const spans: Span[] = [];
  const stack: Open[] = [];
  const style = (): SpanStyle => {
    const out: SpanStyle = {};
    for (const o of stack) {
      if (o.kind === "b") out.bold = true;
      else if (o.kind === "i") out.italic = true;
      else if (o.kind === "u") out.underline = true;
      else if (o.kind === "c") out.color = o.value as string;
      else if (o.kind === "s") out.size = o.value as number;
      else out.font = o.value as SpanFont;
    }
    return out;
  };
  const push = (t: string) => {
    if (t === "") return;
    const st = style();
    const prev = spans[spans.length - 1];
    if (prev && sameStyle(prev, st)) prev.text += t;
    else spans.push({ text: t, ...st });
  };

  tokens.forEach((tok, i) => {
    if (typeof tok === "string") return push(tok);
    if (tok.marker) {
      const at = lastIndex(stack, (o) => o.marker === tok.marker);
      if (at >= 0) {
        stack.splice(at, 1);
        return;
      }
      // It opens only if something later closes it, with something in between; otherwise it is text.
      const closes = tokens.findIndex((x, j) => j > i + 1 && typeof x !== "string" && x.marker === tok.marker);
      if (closes < 0) return push(tok.raw);
      stack.push({ kind: tok.marker === "**" ? "b" : "i", marker: tok.marker });
      return;
    }
    const tag = tok.tag!;
    if (tag.open) {
      stack.push(tag.open);
      return;
    }
    const at = lastIndex(stack, (o) => o.kind === tag.closes && !o.marker);
    if (at >= 0) stack.splice(at, 1);
    else push(tok.raw);
  });
  return spans.map((s) => ({ ...s, text: restore(s.text) }));
}

/** One line of the body as runs of text, keeping a leading "# " or "- " as plain text. */
export function parseLine(line: string): Span[] {
  const prefix = line.match(LINE_PREFIX)?.[0] ?? "";
  const rest = parseInline(line.slice(prefix.length));
  return prefix ? [{ text: prefix }, ...rest] : rest;
}

/** The marker text for one run (it holds no line break). */
function spanToText(s: Span): string {
  let out = escapeInline(s.text);
  if (out === "") return "";
  if (s.bold) out = `**${out}**`;
  if (s.italic) out = `*${out}*`;
  if (s.underline) out = `{u}${out}{/u}`;
  if (s.color) out = `{c=${s.color}}${out}{/c}`;
  if (s.size !== undefined && s.size !== 1) out = `{s=${Number(s.size.toFixed(2))}}${out}{/s}`;
  if (s.font) out = `{f=${s.font}}${out}{/f}`;
  return out;
}

/** The inverse of parseLine. A leading "# " or "- " is kept as it is. */
export function lineToText(spans: Span[]): string {
  const plain = spans.map((s) => s.text).join("");
  let keep = plain.match(LINE_PREFIX)?.[0].length ?? 0;
  let out = "";
  for (const s of spans) {
    if (keep > 0) {
      const raw = s.text.slice(0, keep);
      out += raw;
      keep -= raw.length;
      if (s.text.length > raw.length) out += spanToText({ ...s, text: s.text.slice(raw.length) });
    } else out += spanToText(s);
  }
  return out;
}

/** A whole body as one list of runs, with "\n" between lines (for editing). */
export function textToSpans(text: string): Span[] {
  const out: Span[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (i > 0) out.push({ text: "\n" });
    out.push(...parseLine(line));
  });
  return out;
}

/** The inverse of textToSpans. Markers never run across a line break. */
export function spansToText(spans: Span[]): string {
  const lines: Span[][] = [[]];
  for (const s of spans) {
    s.text.split("\n").forEach((piece, i) => {
      if (i > 0) lines.push([]);
      if (piece) lines[lines.length - 1].push({ ...s, text: piece });
    });
  }
  return lines.map(lineToText).join("\n");
}

export function parseRich(text: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | undefined;
  const close = () => {
    if (open) blocks.push(open);
    open = undefined;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.trim() === "") {
      close();
      continue;
    }
    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    if (heading) {
      close();
      blocks.push({ type: "heading", spans: parseInline(heading[1]) });
    } else if (bullet) {
      if (open?.type !== "bullets") {
        close();
        open = { type: "bullets", items: [] };
      }
      open.items.push(parseInline(bullet[1]));
    } else {
      if (open?.type !== "paragraph") {
        close();
        open = { type: "paragraph", lines: [] };
      }
      open.lines.push(parseInline(line.trim()));
    }
  }
  close();
  return blocks;
}

/** The words of a body without any markers, for speaker notes and for naming and searching a slide. */
export function richToPlain(text: string): string {
  const words = (spans: Span[]) => spans.map((s) => s.text).join("");
  return parseRich(text)
    .map((b) => (b.type === "heading" ? words(b.spans) : b.type === "bullets" ? b.items.map((i) => `- ${words(i)}`).join("\n") : b.lines.map(words).join("\n")))
    .join("\n");
}
