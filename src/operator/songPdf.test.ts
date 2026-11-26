import { describe, expect, it } from "vitest";
import type { Song } from "../lib/types";
import { makeSongsPdf } from "./songPdf";

const song = (title: string): Song => ({
  id: title,
  title,
  author: "Someone",
  licenseStatus: "user-owned",
  language: "en",
  tags: [],
  sections: [
    { id: "v1", type: "verse", lyrics: "First line\nSecond line\n\nThird line" },
    { id: "c", type: "chorus", lyrics: "Chorus line" },
  ],
  arrangement: [],
});

describe("makeSongsPdf", () => {
  it("puts each song on a page of its own", async () => {
    const pdf = await (await makeSongsPdf([{ song: song("One") }, { song: song("Two") }])).text();
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf).toMatch(/\/Count 2\b/);
  });
});
