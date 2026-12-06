import { describe, expect, it } from "vitest";
import type { PlaylistItem, Song } from "../lib/types";
import { planRows } from "./servicePlan";

const song: Song = {
  id: "s1",
  title: "Amazing Grace",
  author: "John Newton",
  licenseStatus: "public-domain",
  language: "en",
  tags: [],
  sections: [
    { id: "V1", type: "verse", lyrics: "Amazing grace" },
    { id: "C", type: "chorus", lyrics: "My chains are gone" },
  ],
  arrangement: [],
};

const items: PlaylistItem[] = [
  { kind: "section", id: "a", title: " Welcome " },
  { kind: "song", id: "b", songId: "s1", arrangement: ["V1", "C", "V1"] },
  { kind: "scripture", id: "c", reference: "John 3:16", title: "", version: "NIV", text: "", hidden: true },
  { kind: "placeholder", id: "d", accepts: "song", label: "Closing song" },
  { kind: "blank", id: "e" },
];

describe("planRows", () => {
  const rows = planRows(items, [song]);

  it("keeps the order, with sections as headings", () => {
    expect(rows.map((r) => r.type)).toEqual(["section", "item", "item", "item", "item"]);
    expect(rows[0]).toEqual({ type: "section", title: "Welcome" });
  });

  it("numbers slides like the service order on screen, leaving empty slots unnumbered", () => {
    expect(rows.flatMap((r) => (r.type === "item" ? [r.n] : []))).toEqual([1, 2, undefined, 3]);
  });

  it("shows who wrote a song and the order it is sung", () => {
    expect(rows[1]).toMatchObject({ title: "Amazing Grace", detail: "John Newton  ·  V1 C V1" });
  });

  it("says when a slide is hidden", () => {
    expect(rows[2]).toMatchObject({ title: "John 3:16 NIV" });
    expect((rows[2] as { detail: string }).detail).toMatch(/Hidden/);
  });
});

describe("names chosen for slides", () => {
  const named: PlaylistItem[] = [
    { kind: "offering", id: "o", title: "Offering", message: "", qr: "none", accent: "#fff", orderName: "Tithes and offering" },
    { kind: "blank", id: "b", orderName: "  " },
    { kind: "song", id: "s", songId: "s1", arrangement: [], orderName: "Not used" },
  ];
  const rows = planRows(named, [song]);

  it("prints the chosen name instead of the automatic one", () => {
    expect(rows[0]).toMatchObject({ type: "item", title: "Tithes and offering", kind: "offering" });
  });

  it("goes back to the automatic name when the chosen one is empty, and songs keep their title", () => {
    expect(rows[1]).toMatchObject({ kind: "blank" });
    expect(rows[1].title).not.toBe("  ");
    expect(rows[2]).toMatchObject({ title: "Amazing Grace" });
  });
});
