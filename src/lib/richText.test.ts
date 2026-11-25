import { describe, expect, it } from "vitest";
import { parseInline, parseRich, splitPages } from "./richText";

describe("parseInline", () => {
  it("finds bold and italic", () => {
    expect(parseInline("a **b** *c* _d_")).toEqual([
      { text: "a " },
      { text: "b", bold: true },
      { text: " " },
      { text: "c", italic: true },
      { text: " " },
      { text: "d", italic: true },
    ]);
  });
});

describe("parseRich", () => {
  it("groups lines into paragraphs, bullets and headings", () => {
    const blocks = parseRich("# Welcome\nLine one\nLine two\n\n- Tea\n- Coffee\nAfter");
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "bullets", "paragraph"]);
    expect(blocks[1]).toEqual({ type: "paragraph", lines: [[{ text: "Line one" }], [{ text: "Line two" }]] });
    expect(blocks[2]).toEqual({ type: "bullets", items: [[{ text: "Tea" }], [{ text: "Coffee" }]] });
  });
});

describe("splitPages", () => {
  it("splits at --- lines and drops empty pages", () => {
    expect(splitPages("one\n---\ntwo\n---\n---\n")).toEqual(["one", "two"]);
    expect(splitPages("")).toEqual([""]);
  });
});
