import { describe, expect, it } from "vitest";
import { lineToText, parseInline, parseLine, parseRich, richToPlain, spansToText, splitPages, textToSpans } from "./richText";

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

  it("leaves a marker with nothing to close it as text", () => {
    expect(parseInline("5 * 3 and snake_case")).toEqual([{ text: "5 * 3 and snake_case" }]);
    expect(parseInline("****")).toEqual([{ text: "****" }]);
  });

  it("reads underline, colour, size and font", () => {
    expect(parseInline("a {u}b{/u} {c=#E11D48}c{/c} {s=1.5}d{/s} {f=serif}e{/f}")).toEqual([
      { text: "a " },
      { text: "b", underline: true },
      { text: " " },
      { text: "c", color: "#e11d48" },
      { text: " " },
      { text: "d", size: 1.5 },
      { text: " " },
      { text: "e", font: "serif" },
    ]);
  });

  it("combines and nests markers", () => {
    expect(parseInline("***both***")).toEqual([{ text: "both", bold: true, italic: true }]);
    expect(parseInline("{c=#ff0000}red **and bold**{/c} plain")).toEqual([
      { text: "red ", color: "#ff0000" },
      { text: "and bold", color: "#ff0000", bold: true },
      { text: " plain" },
    ]);
  });

  it("treats unknown or unfinished tags as text", () => {
    expect(parseInline("{c=red}x{/c}")).toEqual([{ text: "{c=red}x{/c}" }]);
    expect(parseInline("{s=99}x{/s}")).toEqual([{ text: "{s=99}x{/s}" }]);
    expect(parseInline("a {/u} b")).toEqual([{ text: "a {/u} b" }]);
    // An opening tag that is never closed lasts to the end of the line.
    expect(parseInline("a {u}b")).toEqual([{ text: "a " }, { text: "b", underline: true }]);
  });

  it("lets a backslash turn a marker into plain text", () => {
    expect(parseInline("2 \\* 3 \\* 4 {u}x{/u} \\{u\\}")).toEqual([{ text: "2 * 3 * 4 " }, { text: "x", underline: true }, { text: " {u}" }]);
  });
});

describe("saving formatted text", () => {
  it("round-trips every kind of run, including awkward characters", () => {
    const spans = [
      { text: "Plain * _ { } \\ text " },
      { text: "bold", bold: true },
      { text: " " },
      { text: "all of it", bold: true, italic: true, underline: true, color: "#e11d48", size: 1.5, font: "serif" as const },
      { text: "\n" },
      { text: "second line", size: 0.75 },
    ];
    expect(textToSpans(spansToText(spans))).toEqual(spans);
  });

  it("never lets a marker run across a line break", () => {
    expect(spansToText([{ text: "one\ntwo", bold: true }])).toBe("**one**\n**two**");
  });

  it("keeps a leading # or - as it was typed", () => {
    expect(parseLine("# Title *x*")).toEqual([{ text: "# " }, { text: "Title " }, { text: "x", italic: true }]);
    expect(lineToText(parseLine("- a **b**"))).toBe("- a **b**");
    expect(lineToText(parseLine("* a bullet"))).toBe("* a bullet");
  });

  it("writes old text (bold, italic only) back unchanged", () => {
    const old = "# Welcome\nLine **one**\n\n- Tea\n- *Coffee*";
    expect(spansToText(textToSpans(old))).toBe(old);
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

describe("richToPlain", () => {
  it("drops every marker", () => {
    expect(richToPlain("# Hi {c=#ff0000}there{/c}\n**Bold** line\n\n- one\n- {u}two{/u}")).toBe("Hi there\nBold line\n- one\n- two");
  });
});

describe("splitPages", () => {
  it("splits at --- lines and drops empty pages", () => {
    expect(splitPages("one\n---\ntwo\n---\n---\n")).toEqual(["one", "two"]);
    expect(splitPages("")).toEqual([""]);
  });
});
