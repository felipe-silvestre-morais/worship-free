import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arrange } from "./arrange.mjs";
import { parseScore } from "./score.mjs";

const abc = readFileSync(new URL("./scores/amazing-grace.abc", import.meta.url), "utf8");
const hymn = JSON.parse(readFileSync(new URL("./hymns/amazing-grace.json", import.meta.url), "utf8"));

describe("arrange", () => {
  const pieces = arrange(parseScore(abc), hymn);
  const piece = (name) => pieces.find((p) => p.name === name);

  it("starts each verse's first word with its music, after three count-in beats", () => {
    const body = piece("V2 body");
    expect(body.words[0]).toMatchObject({ page: 0, word: 0, at: 0 });
    expect(body.count).toHaveLength(3);
    expect(body.count[0]).toBeGreaterThan(-2.7);
    expect(body.count[0]).toBeLessThan(body.count[1]);
    expect(body.count[2]).toBeLessThan(-0.7);
    expect(body.cues[0]).toEqual({ page: 0, at: body.count[0] });
    expect(piece("V2 close").count).toBeUndefined();
  });

  it("ends a word where the next begins, and the last on a slide when the slide leaves", () => {
    const { words, cues } = piece("V1 body");
    expect(words[0].end).toBe(words[1].at);
    expect(words.filter((w) => w.page === 0).at(-1).end).toBe(cues[1].at);
    const close = piece("V1 close");
    expect(close.words.at(-1).end).toBeCloseTo(close.length + piece("V2 body").count[0], 2);
    expect(piece("V1 final").words.at(-1).end).toBeGreaterThan(close.words.at(-1).end);
  });

  it("times every word once, whichever way the verse ends", () => {
    for (const v of ["V1", "V2", "V3", "V4"])
      for (const end of ["close", "final"]) {
        const words = [...piece(`${v} body`).words, ...piece(`${v} ${end}`).words];
        const pages = hymn.verses.find((x) => x.id === v).lyrics.split("\n\n").map((page) => page.split(/\s+/).length);
        expect(words.map((w) => [w.page, w.word])).toEqual(pages.flatMap((n, page) => Array.from({ length: n }, (_, word) => [page, word])));
        expect(words.every((w) => w.end > w.at)).toBe(true);
      }
  });

  it("refuses a last note too short for the count-in, rather than timing words backwards", () => {
    const score = parseScore(abc);
    const late = score.syllables.map((s) => (s.beat === 43 ? { ...s, beat: 46 } : s));
    expect(() => arrange({ ...score, syllables: late }, hymn)).toThrow(/see\./);
  });

  it("doesn't change the length of the music", () => {
    expect(pieces.map((p) => p.length)).toEqual([10.13, ...Array(4).fill([28.589, 9.53, 18.398]).flat()]);
  });
});
