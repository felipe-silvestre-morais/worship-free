import { describe, expect, it } from "vitest";
import {
  defaultSequence,
  nextSectionHeader,
  parseSequence,
  parseSongText,
  serializeSongText,
} from "./songText";

describe("nextSectionHeader", () => {
  it("starts verses at 1, even when unmarked lyrics are above", () => {
    expect(nextSectionHeader("", "verse")).toBe("[Verse 1]");
    expect(nextSectionHeader("Some pasted lyrics\nwith no heading\n", "verse")).toBe("[Verse 1]");
  });

  it("numbers a verse after the previous verse above the cursor", () => {
    expect(nextSectionHeader("[Verse 1]\na\n\n[Chorus]\nb\n\n", "verse")).toBe("[Verse 2]");
    expect(nextSectionHeader("[Verse 3]\na\n", "verse")).toBe("[Verse 4]");
    expect(nextSectionHeader("[Verse]\na\n[Verse]\nb\n", "verse")).toBe("[Verse 3]");
  });

  it("leaves the first chorus unnumbered, then counts on", () => {
    expect(nextSectionHeader("[Verse 1]\na\n", "chorus")).toBe("[Chorus]");
    expect(nextSectionHeader("[Chorus]\na\n", "chorus")).toBe("[Chorus 2]");
    expect(nextSectionHeader("[Chorus]\na\n[Chorus 2]\nb\n", "chorus")).toBe("[Chorus 3]");
    expect(nextSectionHeader("[Pre-chorus]\na\n", "pre-chorus")).toBe("[Pre-chorus 2]");
  });

  it("produces headings the parser reads back as separate parts", () => {
    const { sections } = parseSongText("[Chorus]\na\n\n[Chorus 2]\nb");
    expect(sections.map((s) => s.id)).toEqual(["C", "C2"]);
  });
});

describe("parseSongText", () => {
  it("parses section headers into typed sections with stable ids", () => {
    const { sections, warnings } = parseSongText(
      "[Verse 1]\na\nb\n\n[Pre-chorus]\np\n\n[Chorus]\nc\n\n[Verse 2]\nd\n\n[Bridge]\ne",
    );
    expect(warnings).toEqual([]);
    expect(sections.map((s) => [s.id, s.type, s.label])).toEqual([
      ["V1", "verse", "Verse 1"],
      ["PC", "pre-chorus", "Pre-chorus"],
      ["C", "chorus", "Chorus"],
      ["V2", "verse", "Verse 2"],
      ["B", "bridge", "Bridge"],
    ]);
    expect(sections[0].lyrics).toBe("a\nb");
  });

  it("accepts short and alternative header names", () => {
    const { sections } = parseSongText("[V1]\na\n[c]\nb\n[prechorus]\nx\n[Ending]\ny\n[Refrain]\nz");
    expect(sections.map((s) => s.id)).toEqual(["V1", "C", "PC", "E", "R"]);
  });

  it("numbers unnumbered verses automatically", () => {
    const { sections } = parseSongText("[Verse]\na\n\n[Verse]\nb\n\n[Verse]\nc");
    expect(sections.map((s) => s.id)).toEqual(["V1", "V2", "V3"]);
  });

  it("numbers a second unnumbered chorus", () => {
    const { sections } = parseSongText("[Chorus]\na\n[Chorus]\nb");
    expect(sections.map((s) => [s.id, s.label])).toEqual([
      ["C", "Chorus"],
      ["C2", "Chorus 2"],
    ]);
  });

  it("keeps blank lines inside a section as slide breaks but trims the edges", () => {
    const { sections } = parseSongText("[Verse 1]\n\n\na\nb\n\nc\nd\n\n\n");
    expect(sections[0].lyrics).toBe("a\nb\n\nc\nd");
  });

  it("treats text without headers as a single verse", () => {
    const { sections } = parseSongText("line one\nline two");
    expect(sections.map((s) => s.id)).toEqual(["V1"]);
  });

  it("keeps unknown headers as 'other' sections with their own label", () => {
    const { sections } = parseSongText("[Vamp]\nyeah");
    expect(sections[0]).toMatchObject({ type: "other", label: "Vamp" });
  });

  it("warns about duplicate and empty sections", () => {
    const { sections, warnings } = parseSongText("[Verse 1]\na\n[Verse 1]\nb\n[Chorus]\n");
    expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);
    expect(warnings.length).toBe(2);
  });

  it("round-trips through serializeSongText", () => {
    const text = "[Verse 1]\na\nb\n\nc\n\n[Chorus]\nd\n\n[Vamp]\ne";
    const { sections } = parseSongText(text);
    expect(parseSongText(serializeSongText(sections)).sections).toEqual(sections);
  });
});

describe("parseSequence", () => {
  const { sections } = parseSongText("[Verse 1]\na\n[Verse 2]\nb\n[Chorus]\nc\n[Pre-chorus]\nd");

  it("parses ids case-insensitively, with spaces or commas", () => {
    expect(parseSequence("v1 c, V2  C", sections)).toEqual({ ids: ["V1", "C", "V2", "C"], unknown: [] });
  });

  it("accepts full names", () => {
    expect(parseSequence("verse1 chorus pre-chorus", sections).ids).toEqual(["V1", "C", "PC"]);
  });

  it("reports unknown tokens", () => {
    expect(parseSequence("V1 B V9", sections)).toEqual({ ids: ["V1"], unknown: ["B", "V9"] });
  });
});

describe("defaultSequence", () => {
  it("uses written order when there is no chorus", () => {
    const { sections } = parseSongText("[Verse 1]\na\n[Verse 2]\nb");
    expect(defaultSequence(sections)).toEqual(["V1", "V2"]);
  });

  it("repeats pre-chorus and chorus after every verse, bridge before the last chorus", () => {
    const { sections } = parseSongText(
      "[Intro]\ni\n[Verse 1]\na\n[Pre-chorus]\np\n[Chorus]\nc\n[Verse 2]\nb\n[Bridge]\nx\n[Ending]\ne",
    );
    expect(defaultSequence(sections)).toEqual(["I", "V1", "PC", "C", "V2", "PC", "C", "B", "C", "E"]);
  });

  it("treats a refrain like a chorus", () => {
    const { sections } = parseSongText("[Verse 1]\na\n[Refrain]\nr\n[Verse 2]\nb");
    expect(defaultSequence(sections)).toEqual(["V1", "R", "V2", "R"]);
  });

  it("does not lose sections it cannot place", () => {
    const { sections } = parseSongText("[Verse 1]\na\n[Chorus]\nc\n[Vamp]\nv\n[Chorus 2]\nd");
    // "Vamp" is an "other" section (id O); the second chorus is C2. Both are appended.
    expect(defaultSequence(sections)).toEqual(["V1", "C", "O", "C2"]);
  });
});
