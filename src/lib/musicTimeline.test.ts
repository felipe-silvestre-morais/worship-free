import { describe, expect, it } from "vitest";
import { buildTimeline, cueAt, toggleVerse, verseSwitches, type MusicTimeline } from "./musicTimeline";
import type { MusicPiece, Section, Song } from "./types";

const section = (id: string): Section => ({
  id,
  type: id.startsWith("V") ? "verse" : id.startsWith("C") ? "chorus" : "bridge",
  lyrics: "one\n\ntwo",
});

const piece = (mediaId: string, length: number, cues: MusicPiece["cues"] = []): MusicPiece => ({ mediaId, length, cues });

const scored = (id: string) => ({
  body: piece(`${id}-body`, 28, [{ page: 0, at: -0.9 }]),
  close: piece(`${id}-close`, 10, [{ page: 1, at: 1 }]),
  final: piece(`${id}-final`, 14, [{ page: 1, at: 1 }]),
});

const song = (arrangement: string[], ids = ["V1", "C", "V2"]): Song => ({
  id: "s",
  title: "Hymn",
  licenseStatus: "public-domain",
  language: "en",
  tags: [],
  sections: ids.map(section),
  arrangement,
  music: {
    version: 1,
    intro: piece("intro", 9),
    sections: { V1: scored("V1"), C: scored("C"), V2: scored("V2") },
    credits: "",
  },
});

const timeline = (s: Song, itemId = "i1", arrangement?: string[]): MusicTimeline => {
  const result = buildTimeline(s, itemId, arrangement);
  if (!result.ok) throw new Error(`no music for ${result.missing.join()}`);
  return result.timeline;
};

describe("buildTimeline", () => {
  it("plays intro, then body and close, with final only for the last section", () => {
    const { pieces } = timeline(song(["V1", "V2"]));
    expect(pieces.map((p) => p.start)).toEqual([0, 9, 37, 47, 75]);
    expect(pieces.map((p) => p.mediaId)).toEqual(["intro", "V1-body", "V1-close", "V2-body", "V2-final"]);
  });

  it("shows the first verse from the start", () => {
    expect(timeline(song(["V1", "V2"])).cues[0]).toEqual({ slideKey: "i1:0:0", at: 0 });
  });

  it("changes to the first verse again when its singing starts, in case someone moved on during the intro", () => {
    expect(timeline(song(["V1", "V2"])).cues[1]).toEqual({ slideKey: "i1:0:0", at: 8.1 });
  });

  it("brings a verse in early", () => {
    const cue = timeline(song(["V1", "V2"])).cues.find((c) => c.slideKey === "i1:1:0");
    expect(cue?.at).toBeCloseTo(46.1);
  });

  it("gives a repeated chorus its own slides", () => {
    const keys = timeline(song(["V1", "C", "V2", "C"])).cues.map((c) => c.slideKey);
    expect(keys).toContain("i1:1:0");
    expect(keys).toContain("i1:3:0");
  });

  it("uses the item's own order when it has one", () => {
    expect(timeline(song(["V1", "V2"]), "i1", ["V2"]).pieces.map((p) => p.mediaId)).toEqual(["intro", "V2-body", "V2-final"]);
  });

  it("uses the item id, so the same song twice stays apart", () => {
    const { cues } = timeline(song(["V1", "V2"]), "i2");
    expect(cues.length).toBeGreaterThan(0);
    expect(cues.every((c) => c.slideKey.startsWith("i2:"))).toBe(true);
  });

  it("keeps slide keys in step when the order names a part that is gone", () => {
    const { cues } = timeline(song(["V1", "gone", "V2"]));
    expect(cues.map((c) => c.slideKey)).toEqual(["i1:0:0", "i1:0:0", "i1:0:1", "i1:2:0", "i1:2:1"]);
  });

  it("says which sections have no music", () => {
    expect(buildTimeline(song(["V1", "B", "V2", "B"], ["V1", "C", "V2", "B"]), "i1")).toEqual({ ok: false, missing: ["B"] });
  });
});

describe("sung words", () => {
  const sung = (order: string[]): Song => {
    const s = song(order);
    for (const id of ["V1", "V2"]) {
      const { body, close, final } = s.music!.sections[id];
      body.words = [
        { page: 0, word: 0, at: 0, end: 2 },
        { page: 1, word: 0, at: 20, end: 28 },
      ];
      body.count = [-2.5, -1.5, -0.5];
      close.words = [{ page: 1, word: 1, at: 0, end: 7 }];
      final.words = [{ page: 1, word: 1, at: 0, end: 12 }];
    }
    return s;
  };

  it("puts word times and the count-in at their place in the track", () => {
    const { slides } = timeline(sung(["V1", "V2"]));
    expect(slides.get("i1:0:0")).toEqual({ words: [{ word: 0, at: 9, end: 11 }], count: { beats: [6.5, 7.5, 8.5], until: 9 } });
    expect(slides.get("i1:1:0")).toEqual({ words: [{ word: 0, at: 47, end: 49 }], count: { beats: [44.5, 45.5, 46.5], until: 47 } });
  });

  it("joins the words of a slide that runs over two pieces", () => {
    const { slides } = timeline(sung(["V1", "V2"]));
    expect(slides.get("i1:0:1")).toEqual({ words: [{ word: 0, at: 29, end: 37 }, { word: 1, at: 37, end: 44 }] });
    expect(slides.get("i1:1:1")?.words.at(-1)).toEqual({ word: 1, at: 75, end: 87 });
  });

  it("has none for a package without word times", () => {
    expect(timeline(song(["V1", "V2"])).slides.size).toBe(0);
  });
});

describe("cueAt", () => {
  it("finds the slide for a time", () => {
    const line = timeline(song(["V1", "V2"]));
    expect([0, 46, 46.2].map((s) => line.cues[cueAt(line, s)].slideKey)).toEqual(["i1:0:0", "i1:0:1", "i1:1:0"]);
  });
});

describe("verse switches", () => {
  const own = song(["V1", "C", "V2", "C"]);

  it("switches a verse off with its chorus", () => {
    expect(toggleVerse(own, undefined, "V2")).toEqual(["V1", "C"]);
    expect(toggleVerse(own, ["V1", "C"], "V2")).toBeUndefined();
  });

  it("keeps the last verse on", () => {
    expect(toggleVerse(own, ["V1", "C"], "V1")).toEqual(["V1", "C"]);
  });

  it("lists each verse once, and whether it is sung", () => {
    expect(verseSwitches(own, ["V1", "C"]).map((v) => [v.id, v.on])).toEqual([["V1", true], ["V2", false]]);
  });
});
