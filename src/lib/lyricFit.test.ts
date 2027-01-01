import { describe, expect, it } from "vitest";
import { CHARS_PER_ROW, crowdedSlides, isCrowded, ROWS_PER_SLIDE, slideRows, wrappedRows } from "./lyricFit";

describe("wrappedRows", () => {
  it("counts a short line as one row", () => {
    expect(wrappedRows("Amazing grace, how sweet the sound")).toBe(1);
  });

  it("wraps a long line between words", () => {
    const line = "When peace like a river attendeth my way, when sorrows like sea billows roll";
    expect(line.length).toBeGreaterThan(CHARS_PER_ROW);
    expect(wrappedRows(line)).toBe(2);
  });

  it("counts a word longer than a row as several rows", () => {
    expect(wrappedRows("x".repeat(CHARS_PER_ROW * 2 + 1))).toBe(3);
  });

  it("wraps at the given width", () => {
    expect(wrappedRows("aa bb cc", 5)).toBe(2);
    expect(wrappedRows("aa bb", 5)).toBe(1);
  });
});

describe("isCrowded", () => {
  const short = "Holy, holy, holy";

  it("accepts a normal four-line verse", () => {
    const verse = ["Amazing grace, how sweet the sound", "That saved a wretch like me", "I once was lost, but now am found", "Was blind, but now I see"];
    expect(isCrowded(verse)).toBe(false);
  });

  it(`accepts up to ${ROWS_PER_SLIDE} short lines and warns beyond`, () => {
    expect(isCrowded(Array(ROWS_PER_SLIDE).fill(short))).toBe(false);
    expect(isCrowded(Array(ROWS_PER_SLIDE + 1).fill(short))).toBe(true);
  });

  it("counts wrapped rows, so fewer but long lines can be too much", () => {
    const long = "And can it be that I should gain an interest in the Saviour's blood";
    expect(slideRows([long])).toBe(2);
    expect(isCrowded(Array(4).fill(long))).toBe(true);
    expect(isCrowded(Array(3).fill(long))).toBe(false);
  });
});

describe("crowdedSlides", () => {
  const line = "Great is thy faithfulness";

  it("finds nothing in a normal part", () => {
    expect(crowdedSlides([line, line, line, line].join("\n"))).toEqual([]);
  });

  it("flags a part that is one long slide", () => {
    expect(crowdedSlides(Array(8).fill(line).join("\n"))).toEqual([{ page: 0, pages: 1, rows: 8 }]);
  });

  it("is fixed by a blank line in the middle", () => {
    const four = Array(4).fill(line).join("\n");
    expect(crowdedSlides(`${four}\n\n${four}`)).toEqual([]);
  });

  it("checks each slide of a part that is already split", () => {
    const long = "And can it be that I should gain an interest in the Saviour's blood";
    const text = `${line}\n${line}\n\n${[long, long, long, long].join("\n")}`;
    expect(crowdedSlides(text)).toEqual([{ page: 1, pages: 2, rows: 8 }]);
  });
});
