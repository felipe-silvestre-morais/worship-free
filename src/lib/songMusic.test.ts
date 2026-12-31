import { describe, expect, it } from "vitest";
import { savedSong, withoutMusic } from "./songMusic";
import type { MusicPiece, Song } from "./types";

const piece: MusicPiece = { mediaId: "abcdef01", length: 5, cues: [] };
const scored: Song = {
  id: "s1",
  title: "Amazing Grace (with music)",
  licenseStatus: "public-domain",
  language: "en",
  tags: ["hymn", "music"],
  sections: [{ id: "V1", type: "verse", label: "Verse 1", lyrics: "Amazing grace" }],
  arrangement: ["V1"],
  music: { version: 1, intro: piece, sections: { V1: { body: piece, close: piece, final: piece } }, credits: "Piano" },
};

describe("withoutMusic", () => {
  it("makes a plain copy", () => {
    const before = structuredClone(scored);
    const copy = withoutMusic(scored, "new", ["(mit Musik)", "(with music)"]);
    expect(copy).toMatchObject({ id: "new", title: "Amazing Grace", tags: ["hymn"], sections: scored.sections });
    expect(copy).not.toHaveProperty("music");
    expect(scored).toEqual(before);
  });

  it("keeps a title without the ending as it is", () => {
    expect(withoutMusic({ ...scored, title: "Amazing Grace" }, "new", ["(with music)"]).title).toBe("Amazing Grace");
  });
});

describe("savedSong", () => {
  const draft: Song = { ...scored, title: "New title", music: undefined, arrangement: [], sections: [{ id: "V1", type: "verse", lyrics: "Changed" }] };

  it("keeps the music and words when a song with music is saved", () => {
    expect(savedSong(draft, scored)).toEqual({ ...scored, title: "New title" });
  });

  it("saves an ordinary song as typed", () => {
    const { music: _music, ...plain } = scored;
    expect(savedSong(draft, plain).sections).toEqual(draft.sections);
    expect(savedSong(draft, undefined)).toBe(draft);
  });
});
