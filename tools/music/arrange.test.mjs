import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arrange } from "./arrange.mjs";
import { checkRights, pagesOf, parseScore } from "./score.mjs";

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

describe("every hymn", () => {
  const ids = ["amazing-grace", "i-stand-amazed", "holy-holy-holy", "all-creatures", "come-thou-fount", "be-thou-my-vision", "crown-him", "jesus-paid-it-all", "tis-so-sweet", "nothing-but-the-blood", "near-the-cross", "standing-on-the-promises", "mighty-fortress", "all-hail-the-power", "i-need-thee", "it-is-well", "christ-the-lord-is-risen", "o-for-a-thousand-tongues", "praise-to-the-lord", "the-churchs-one-foundation", "to-god-be-the-glory", "what-a-friend", "when-i-survey-hamburg", "when-i-survey-rockingham", "the-solid-rock", "and-can-it-be"];
  it.each(ids)("%s has its rights, and a time for every word", (id) => {
    const h = JSON.parse(readFileSync(new URL(`./hymns/${id}.json`, import.meta.url), "utf8"));
    checkRights(h, new Date());
    const made = arrange(parseScore(readFileSync(new URL(`./scores/${h.score}`, import.meta.url), "utf8")), h);
    for (const v of h.verses)
      for (const end of ["close", "final"]) {
        const [body, last] = ["body", end].map((part) => made.find((p) => p.name === `${v.id} ${part}`));
        const words = [...body.words, ...last.words];
        expect(words.map((w) => [w.page, w.word])).toEqual(pagesOf(v).flatMap((page, p) => page.map((_, i) => [p, i])));
        expect(words.every((w) => w.end > w.at)).toBe(true);
        expect([...body.cues, ...last.cues].map((c) => c.page)).toEqual(pagesOf(v).map((_, i) => i));
      }
  });
});

describe("arrange, other hymns", () => {
  it("never plays above what the piano recordings reach", () => {
    const { h, score } = load("come-thou-fount");
    const pitches = arrange(score, h).flatMap((p) => p.piano.map((n) => n.pitch));
    expect(Math.max(...pitches)).toBeLessThanOrEqual(86);
  });

  const load = (id) => {
    const h = JSON.parse(readFileSync(new URL(`./hymns/${id}.json`, import.meta.url), "utf8"));
    return { h, score: parseScore(readFileSync(new URL(`./scores/${h.score}`, import.meta.url), "utf8")) };
  };

  it("holds the last note between verses, but not at the end", () => {
    const { h, score } = load("crown-him");
    const close = (hold) => arrange(score, { ...h, hold }).find((p) => p.name === "V1 close");
    expect(close(8).length - close(4).length).toBeCloseTo((4 * 60) / h.tempo, 1);
    const final = (hold) => arrange(score, { ...h, hold }).find((p) => p.name === "V1 final").length;
    expect(final(8)).toBe(final(4));
  });

  it("strikes a repeated note only in the verses that sing it", () => {
    const { h, score } = load("holy-holy-holy");
    const made = arrange(score, h);
    // Beat 9: "Lord" is held in verse 1, and "the" is sung in verse 2. B is MIDI 71.
    const strikes = (id) => made.find((p) => p.name === `${id} body`).piano.filter((n) => n.pitch === 71 && Math.abs(n.start - (9 * 60) / h.tempo) < 0.15).length;
    expect([strikes("V1"), strikes("V2")]).toEqual([0, 1]);
  });

  it("counts a hymn in 6/8 in groups of three eighths", () => {
    const { h, score } = load("near-the-cross");
    const body = arrange(score, h).find((p) => p.name === "V2 body");
    expect(body.count).toHaveLength(3);
    expect(body.count[2]).toBeCloseTo((-1.5 * 60) / h.tempo, 1);
    expect(body.count[0]).toBeCloseTo((-4.5 * 60) / h.tempo, 1);
  });

  it("keeps the bass going under quick repeated notes", () => {
    const { h, score } = load("standing-on-the-promises");
    // The first bar has only dotted pairs, over one bass note: B flat, MIDI 46, struck every two beats.
    const bass = arrange(score, h).find((p) => p.name === "V1 body").piano.filter((n) => n.pitch === 46 && n.start < (3.5 * 60) / h.tempo);
    expect(bass.map((n) => Math.round((n.start * h.tempo) / 60))).toEqual([0, 2]);
  });

  it("refuses a meter it can't play", () => {
    expect(() => arrange(parseScore(abc), { ...hymn, meter: "5/4" })).toThrow(/5\/4/);
  });
});
