import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ORDINANCES } from "./ordinances";
import { mediaIdsIn } from "./pack";
import { buildPlaylistSlides } from "./slides";
import type { OrdinanceItem, Playlist } from "./types";

const slidesOf = (item: OrdinanceItem) => buildPlaylistSlides({ id: "p", name: "Sunday", items: [item] } satisfies Playlist, []).slides;

describe("communion and baptism slides", () => {
  const communion: OrdinanceItem = {
    id: "c",
    kind: "communion",
    title: "The Lord’s Supper",
    reference: "1 Corinthians 11:26",
    version: "WEB",
    text: "For as often as you eat this bread and drink this cup, you proclaim the Lord’s death until he comes.",
    picture: { mediaId: "abc123", name: "communion-cups-tray.jpg", position: "background", fit: "cover", dim: 0.55 },
  };

  it("makes one slide with the heading, the verse, its reference and the picture", () => {
    const [slide, ...rest] = slidesOf(communion);
    expect(rest).toEqual([]);
    expect(slide).toMatchObject({ kind: "communion", title: "The Lord’s Supper", footer: "1 Corinthians 11:26 (WEB)", label: "The Lord’s Supper" });
    expect(slide.rich?.body).toBe(communion.text);
    expect(slide.picture?.mediaId).toBe("abc123");
  });

  it("shows just the heading when there is no verse", () => {
    const [slide] = slidesOf({ ...communion, kind: "baptism", title: "Baptism", text: "", picture: undefined });
    expect(slide).toMatchObject({ kind: "baptism", title: "Baptism", footer: undefined, picture: undefined });
  });

  it("takes the chosen picture into backups", () => {
    expect([...mediaIdsIn({ playlists: [{ items: [communion] }] })]).toEqual(["abc123"]);
  });
});

describe("ready-made pictures and verses", () => {
  const credits = readFileSync("public/ordinances/CREDITS.md", "utf8");

  for (const [kind, set] of Object.entries(ORDINANCES)) {
    it(`${kind}: every picture ships with the app and is credited`, () => {
      expect(set.pictures.length).toBeGreaterThanOrEqual(1);
      for (const p of set.pictures) {
        expect(existsSync(`public/ordinances/${p.file}`), p.file).toBe(true);
        expect(credits).toContain(p.file);
        expect(p.credit).toBeTruthy();
      }
      expect(new Set(set.pictures.map((p) => p.id)).size).toBe(set.pictures.length);
    });

    it(`${kind}: offers at least five verses`, () => {
      expect(set.verses.length).toBeGreaterThanOrEqual(5);
      for (const v of set.verses) expect(v.ref && v.text.length > 20).toBeTruthy();
    });
  }
});
