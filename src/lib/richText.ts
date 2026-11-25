// A very small formatting language for text slides, close to what people type in a chat app:
//
//   # Heading
//   A paragraph. Lines next to each other stay in the same paragraph,
//   on separate lines. **Bold** and *italic* work inside a line.
//
//   - A bullet
//   - Another bullet
//
//   ---            (a line with only dashes starts a new slide)

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export type Block =
  | { type: "heading"; spans: Span[] }
  | { type: "paragraph"; lines: Span[][] }
  | { type: "bullets"; items: Span[][] };

const PAGE_BREAK = /^\s*-{3,}\s*$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const HEADING = /^\s*#{1,3}\s+(.*)$/;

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

/** **bold** and *italic* (or _italic_) inside one line. */
export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) spans.push({ text: text.slice(last, match.index) });
    if (match[1] !== undefined) spans.push({ text: match[1], bold: true });
    else spans.push({ text: match[2] ?? match[3], italic: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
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
