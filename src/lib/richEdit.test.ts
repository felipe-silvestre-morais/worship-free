import { describe, expect, it } from "vitest";
import { applyStyle, insertAt, lookOf, tidy } from "./richEdit";
import type { Span } from "./richText";

const words: Span[] = [{ text: "Praise the Lord" }];

describe("giving part of the text a look", () => {
  it("changes only the chosen words", () => {
    expect(applyStyle(words, 7, 10, { bold: true })).toEqual([{ text: "Praise " }, { text: "the", bold: true }, { text: " Lord" }]);
  });

  it("works across runs and joins neighbours that end up alike", () => {
    const spans: Span[] = [{ text: "Praise ", bold: true }, { text: "the Lord" }];
    expect(applyStyle(spans, 3, 11, { bold: true })).toEqual([{ text: "Praise the ", bold: true }, { text: "Lord" }]);
  });

  it("takes a look away with null, and leaves the rest of the look alone", () => {
    const spans: Span[] = [{ text: "Praise", bold: true, color: "#ff0000" }];
    expect(applyStyle(spans, 0, 6, { color: null })).toEqual([{ text: "Praise", bold: true }]);
    expect(applyStyle(spans, 0, 6, { bold: false })).toEqual([{ text: "Praise", color: "#ff0000" }]);
  });

  it("does nothing to an empty selection", () => {
    expect(applyStyle(words, 4, 4, { bold: true })).toBe(words);
  });

  it("keeps line breaks plain", () => {
    expect(applyStyle([{ text: "one\ntwo" }], 0, 7, { underline: true })).toEqual([
      { text: "one", underline: true },
      { text: "\n" },
      { text: "two", underline: true },
    ]);
  });
});

describe("what the toolbar shows", () => {
  const spans: Span[] = [{ text: "Praise ", bold: true, size: 1.5 }, { text: "the", bold: true }, { text: " Lord" }];

  it("is on only when everything selected has the look", () => {
    expect(lookOf(spans, 0, 10).bold).toBe(true);
    expect(lookOf(spans, 0, 15).bold).toBe(false);
  });
  it("says so when the selection mixes values", () => {
    expect(lookOf(spans, 0, 7).size).toBe(1.5);
    expect(lookOf(spans, 0, 10).size).toBe("mixed");
    expect(lookOf(spans, 10, 15).size).toBeUndefined();
  });
  it("shows the letter before a bare cursor", () => {
    expect(lookOf(spans, 3, 3).bold).toBe(true);
    expect(lookOf(spans, 12, 12).bold).toBe(false);
    expect(lookOf(spans, 0, 0).bold).toBe(true);
  });
});

describe("typing with a look chosen first", () => {
  it("puts the new text in the middle of a run", () => {
    expect(insertAt(words, 7, "all ", { bold: true })).toEqual([{ text: "Praise " }, { text: "all ", bold: true }, { text: "the Lord" }]);
  });
  it("works at either end", () => {
    expect(insertAt(words, 0, "O ", { italic: true })).toEqual([{ text: "O ", italic: true }, { text: "Praise the Lord" }]);
    expect(insertAt(words, 15, "!", { italic: true })).toEqual([{ text: "Praise the Lord" }, { text: "!", italic: true }]);
    expect(insertAt([], 0, "x", { bold: true })).toEqual([{ text: "x", bold: true }]);
  });
});

describe("tidy", () => {
  it("drops empty runs and joins equal ones", () => {
    expect(tidy([{ text: "a" }, { text: "" }, { text: "b" }, { text: "c", bold: true }])).toEqual([{ text: "ab" }, { text: "c", bold: true }]);
  });
});
