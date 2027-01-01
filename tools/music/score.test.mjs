import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRights, pageBeats, parseScore, wordBeats } from "./score.mjs";

const abc = readFileSync(new URL("./scores/amazing-grace.abc", import.meta.url), "utf8");
const hymn = JSON.parse(readFileSync(new URL("./hymns/amazing-grace.json", import.meta.url), "utf8"));

describe("parseScore", () => {
  it("reads Amazing Grace", () => {
    const { voices, beats, syllables } = parseScore(abc);
    expect(beats).toBe(48);
    expect(Object.keys(voices).sort()).toEqual(["S1V1", "S1V2", "S2V1", "S2V2"]);
    for (const notes of Object.values(voices)) expect(notes.at(-1).beat + notes.at(-1).beats).toBe(48);
    const pitches = voices.S1V1.map((n) => n.pitch);
    expect([Math.min(...pitches), Math.max(...pitches)]).toEqual([62, 74]);
    expect(syllables.find((s) => s.verse === 1 && s.text === "I").beat).toBe(24);
  });

  it("refuses voices of different lengths", () => {
    expect(() => parseScore(abc.replace("[V: S1V2]  B, | B,2 D |", "[V: S1V2]  B, | B,2 |"))).toThrow(/different lengths/);
  });

  it("refuses notes it does not understand, rather than playing wrong ones", () => {
    expect(() => parseScore(abc.replace("D | G2 B/G/", "D | z2 B/G/"))).toThrow(/z2/);
  });
});

describe("pageBeats", () => {
  const { syllables } = parseScore(abc);
  const [v1, , , v4] = hymn.verses;

  it("finds the beat where each slide of a verse starts", () => {
    expect(hymn.verses.map((v) => pageBeats(syllables, v, hymn.verses))).toEqual([[0, 24], [0, 24], [0, 24], [0, 24]]);
  });

  it("refuses a slide whose words are not the ones under the notes", () => {
    expect(() => pageBeats(syllables, { ...v1, lyrics: v1.lyrics.replace("I once", "You once") }, hymn.verses)).toThrow(/You/);
    expect(() => pageBeats(syllables, { ...v4, ownWords: false }, hymn.verses)).toThrow(/When/);
  });
});

describe("wordBeats", () => {
  const { syllables } = parseScore(abc);
  const [v1, , , v4] = hymn.verses;

  it("finds the beat of every word", () => {
    const words = wordBeats(syllables, v1, hymn.verses);
    expect(words).toHaveLength(26);
    expect(words.slice(0, 3)).toEqual([
      { page: 0, word: 0, beat: 0 },
      { page: 0, word: 1, beat: 4 },
      { page: 0, word: 2, beat: 6 },
    ]);
    expect(words.find((w) => w.page === 1)).toEqual({ page: 1, word: 0, beat: 24 });
  });

  it("places the words of a verse printed below the music, by its syllables", () => {
    const words = wordBeats(syllables, v4, hymn.verses);
    expect(words.slice(0, 7).map((w) => w.beat)).toEqual([0, 1, 3, 4, 6, 7, 10]);
  });

  it("refuses a verse whose syllables don't fit the notes, or aren't its words", () => {
    const sung = (from, to) => ({ ...v4, sung: v4.sung.replace(from, to) });
    expect(() => wordBeats(syllables, sung("thou-sand", "thousand"), hymn.verses)).toThrow(/syllables/);
    expect(() => wordBeats(syllables, sung("years", "days"), hymn.verses)).toThrow(/days/);
    expect(() => wordBeats(syllables, { ...v4, sung: undefined }, hymn.verses)).toThrow(/sung/);
  });
});

describe("checkRights", () => {
  const today = new Date("2026-12-31");
  const person = { name: "A. Person", role: "words" };
  const record = (people, more = {}) => ({ rights: { source: "A hymnal, 1900", checkedBy: "Someone", checkedOn: "2026-12-31", people, ...more } });

  it("accepts Amazing Grace", () => {
    expect(() => checkRights(hymn, today)).not.toThrow();
  });

  it("refuses a hymn without a full rights record", () => {
    expect(() => checkRights({}, today)).toThrow(/rights record/);
    expect(() => checkRights(record([]), today)).toThrow(/rights record/);
    expect(() => checkRights(record([{ ...person, died: 1900 }], { checkedBy: "" }), today)).toThrow(/checked/);
    expect(() => checkRights(record([person]), today)).toThrow(/A\. Person/);
    expect(() => checkRights(record([{ ...person, died: 1956 }]), today)).toThrow(/A\. Person/);
    expect(() => checkRights(record([{ ...person, died: 1955 }]), today)).not.toThrow();
    expect(() => checkRights(record([{ ...person, died: 2010, release: "Public domain, 2007" }]), today)).not.toThrow();
  });

  it("accepts a missing death year only for work so old that nobody could still be protected", () => {
    expect(() => checkRights(record([{ ...person, workFrom: 1850 }]), today)).not.toThrow();
    expect(() => checkRights(record([{ ...person, workFrom: 1880 }]), today)).toThrow(/A\. Person/);
  });
});

describe("parseScore, other notations", () => {
  const abc = (s, a = "D4", t = "F,4", b = "D,4", w = "") => `K: D\n[V: S1V1] ${s} |]\n${w}[V: S1V2] ${a} |]\n[V: S2V1] ${t} |]\n[V: S2V2] ${b} |]`;
  const melody = (text) => parseScore(abc(text)).voices.S1V1.map((n) => [n.pitch, n.beats]);

  it("keeps a sharp, flat or natural until the end of the bar", () => {
    expect(melody("^G G | G =F").map((n) => n[0])).toEqual([68, 68, 67, 65]);
    expect(melody("_B B, | B F").map((n) => n[0])).toEqual([70, 59, 71, 66]);
  });

  it("reads quarter-beat notes", () => {
    expect(melody("D/ E//F// D3").map((n) => n[1])).toEqual([0.5, 0.25, 0.25, 3]);
  });

  it("marks a melody note that only some verses sing, and ties it in the other voices", () => {
    const { voices } = parseScore(abc("D.- D F2", "D.- D D2", ".(F, G,) F,2"));
    expect(voices.S1V1.map((n) => [n.beat, n.beats, !!n.optional])).toEqual([[0, 1, false], [1, 1, true], [2, 2, false]]);
    expect(voices.S1V2.map((n) => n.beats)).toEqual([2, 2]);
    expect(voices.S2V1).toHaveLength(3);
  });
});
