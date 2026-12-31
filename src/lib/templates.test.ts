import { describe, expect, it } from "vitest";
import { isRemoteCommand } from "./remote";
import { buildPlaylistSlides } from "./slides";
import { datedName, defaultTemplate, firstSlot, fromTemplate, templateFromPlaylist, undatedName } from "./templates";

describe("playlist names from templates", () => {
  it("adds the date, and takes it off again when saved back as a template", () => {
    const name = datedName("Sunday service", new Date(2026, 10, 29));
    expect(name).not.toBe("Sunday service");
    expect(undatedName(name)).toBe("Sunday service");
    expect(undatedName("Evening, Psalm 23")).toBe("Evening, Psalm 23");
    expect(undatedName("Carols")).toBe("Carols");
  });
});
import type { Playlist } from "./types";

describe("service templates", () => {
  it("has the usual Sunday order, with empty slots to fill", () => {
    const t = defaultTemplate();
    const order = t.items.map((i) => (i.kind === "section" ? i.title : i.kind === "placeholder" ? `[${i.accepts}]` : i.kind));
    expect(order).toEqual([
      "countdown",
      "[scripture]",
      "Worship",
      "[song]",
      "[song]",
      "[song]",
      "Sermon",
      "[scripture]",
      "Offering",
      "[slide]",
      "Closing",
      "[song]",
    ]);
  });

  it("makes a playlist with fresh ids each time", () => {
    const a = fromTemplate(defaultTemplate(), "A");
    const b = fromTemplate(defaultTemplate(), "B");
    expect(a.items).toHaveLength(12);
    expect(new Set([...a.items, ...b.items].map((i) => i.id)).size).toBe(24);
  });

  it("sections and empty slots put nothing on the screen", () => {
    const playlist = fromTemplate(defaultTemplate(), "Sunday");
    const { slides } = buildPlaylistSlides(playlist, [], { maxLines: 8 });
    expect(slides.map((s) => s.kind)).toEqual(["countdown"]);
  });

  it("finds the first empty song slot", () => {
    const playlist = fromTemplate(defaultTemplate(), "Sunday");
    expect(firstSlot(playlist.items, "song")).toBe(playlist.items[3]);
  });

  it("can turn a playlist's songs and readings into slots", () => {
    const playlist: Playlist = {
      id: "p",
      name: "Last week",
      items: [
        { id: "1", kind: "section", title: "Worship" },
        { id: "2", kind: "song", songId: "s1" },
        { id: "3", kind: "scripture", reference: "Psalm 23", text: "The Lord is my shepherd" },
        { id: "4", kind: "blank" },
      ],
    };
    const slots = templateFromPlaylist(playlist, "Order", true);
    expect(slots.items.map((i) => i.kind)).toEqual(["section", "placeholder", "placeholder", "blank"]);
    expect(slots.items.some((i) => "id" in i)).toBe(false);
    const kept = templateFromPlaylist(playlist, "Order", false);
    expect(kept.items[1]).toEqual({ kind: "song", songId: "s1" });
  });
});

describe("phone remote commands", () => {
  it("accepts only the remote's buttons", () => {
    expect(isRemoteCommand({ action: "next" })).toBe(true);
    expect(isRemoteCommand({ action: "music" })).toBe(true);
    expect(isRemoteCommand({ action: "goto", index: 4 })).toBe(true);
    expect(isRemoteCommand({ action: "goto", index: -1 })).toBe(false);
    expect(isRemoteCommand({ action: "goto", index: 1.5 })).toBe(false);
    expect(isRemoteCommand({ action: "stop" })).toBe(false);
    expect(isRemoteCommand({ action: "__proto__" })).toBe(false);
    expect(isRemoteCommand("next")).toBe(false);
    expect(isRemoteCommand(null)).toBe(false);
  });
});
