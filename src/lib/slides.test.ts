import { describe, expect, it } from "vitest";
import { announcementColumns, buildPlaylistSlides, buildSongSlides, splitLyrics, splitScripture } from "./slides";
import type { Playlist, Song } from "./types";

const song: Song = {
  id: "s1",
  title: "Test Song",
  licenseStatus: "public-domain",
  language: "en",
  tags: [],
  sections: [
    { id: "v1", type: "verse", label: "Verse 1", lyrics: "line a\nline b" },
    { id: "v2", type: "verse", label: "Verse 2", lyrics: "line c\nline d" },
    { id: "c", type: "chorus", lyrics: "chorus 1\nchorus 2" },
  ],
  arrangement: ["v1", "c", "v2", "c"],
};

describe("splitLyrics", () => {
  it("splits on blank lines", () => {
    expect(splitLyrics("a\nb\n\nc\nd")).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("ignores extra blank lines and trims whitespace", () => {
    expect(splitLyrics("\n\n a \n b \n\n\n\n c \n")).toEqual([["a", "b"], ["c"]]);
  });

  it("splits a long block when maxLines is set", () => {
    expect(splitLyrics("1\n2\n3\n4\n5", { maxLines: 2 })).toEqual([["1", "2"], ["3", "4"], ["5"]]);
  });

  it("returns no slides for empty lyrics", () => {
    expect(splitLyrics("  \n \n")).toEqual([]);
  });
});

describe("buildSongSlides", () => {
  it("follows the arrangement and repeats the chorus", () => {
    const slides = buildSongSlides(song, { keyPrefix: "p" });
    expect(slides.map((s) => s.label)).toEqual(["Verse 1", "Chorus", "Verse 2", "Chorus"]);
    expect(slides[1].lines).toEqual(["chorus 1", "chorus 2"]);
    expect(slides[3].lines).toEqual(["chorus 1", "chorus 2"]);
  });

  it("gives every slide a unique key", () => {
    const keys = buildSongSlides(song, { keyPrefix: "p" }).map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("uses an arrangement override when given", () => {
    const slides = buildSongSlides(song, { keyPrefix: "p", arrangement: ["v2"] });
    expect(slides.map((s) => s.label)).toEqual(["Verse 2"]);
  });

  it("skips arrangement ids that do not exist", () => {
    const slides = buildSongSlides(song, { keyPrefix: "p", arrangement: ["v1", "nope"] });
    expect(slides).toHaveLength(1);
  });

  it("puts the credits on the first slide only", () => {
    const credited: Song = { ...song, author: "A. Writer", copyright: "2001 Publisher", ccliNumber: "1234" };
    const slides = buildSongSlides(credited, { keyPrefix: "p" });
    expect(slides[0].footer).toBe("Test Song — A. Writer · © 2001 Publisher · CCLI Song #1234");
    expect(slides.slice(1).every((s) => s.footer === undefined)).toBe(true);
  });

  it("uses the default sequence when the song has none", () => {
    const slides = buildSongSlides({ ...song, arrangement: [] }, { keyPrefix: "p" });
    expect(slides.map((s) => s.label)).toEqual(["Verse 1", "Chorus", "Verse 2", "Chorus"]);
  });

  it("numbers multi-slide sections (e.g. 'Verse 1 (2/2)')", () => {
    const long: Song = {
      ...song,
      sections: [{ id: "v1", type: "verse", label: "Verse 1", lyrics: "a\nb\n\nc\nd" }],
      arrangement: ["v1"],
    };
    const labels = buildSongSlides(long, { keyPrefix: "p" }).map((s) => s.label);
    expect(labels).toEqual(["Verse 1 (1/2)", "Verse 1 (2/2)"]);
  });
});

describe("slides with word times", () => {
  it("marks only the slides whose words have times", () => {
    const piece = { mediaId: "abcdef01", length: 5, cues: [] };
    const hymn: Song = {
      id: "h",
      title: "Hymn",
      licenseStatus: "public-domain",
      language: "en",
      tags: [],
      sections: ["V1", "V2"].map((id) => ({ id, type: "verse", lyrics: "one\n\ntwo" })),
      arrangement: ["V1", "V2"],
      music: {
        version: 1,
        intro: piece,
        sections: {
          V1: { body: { ...piece, words: [{ page: 0, word: 0, at: 0, end: 1 }] }, close: { ...piece, words: [{ page: 1, word: 0, at: 0, end: 1 }] }, final: piece },
          V2: { body: piece, close: piece, final: piece },
        },
        credits: "",
      },
    };
    expect(buildSongSlides(hymn, { keyPrefix: "i" }).map((s) => s.timed)).toEqual([true, true, undefined, undefined]);
  });
});

describe("buildPlaylistSlides", () => {
  it("flattens songs and other slides in order and tracks item boundaries", () => {
    const playlist: Playlist = {
      id: "p1",
      name: "Sunday",
      items: [
        { kind: "text", id: "t1", title: "Welcome", body: "Good morning" },
        { kind: "song", id: "i2", songId: "s1" },
        { kind: "blank", id: "b1" },
      ],
    };
    const { slides, itemStarts } = buildPlaylistSlides(playlist, [song]);
    expect(slides.map((s) => s.kind)).toEqual(["text", "song", "song", "song", "song", "blank"]);
    expect(itemStarts).toEqual([0, 1, 5]);
  });

  it("builds every other slide type", () => {
    const countdown = { mode: "duration" as const, seconds: 300, until: "" };
    const playlist: Playlist = {
      id: "p1",
      name: "Sunday",
      items: [
        { kind: "text", id: "t", title: "Welcome", body: "Line 1\nLine 2" },
        { kind: "scripture", id: "sc", reference: "John 3:16", version: "KJV", text: "a\nb\n\nc" },
        { kind: "image", id: "im", mediaId: "m1", fit: "cover", caption: "Notices" },
        { kind: "video", id: "vi", mediaId: "m2", fit: "contain", loop: true, muted: false },
        { kind: "countdown", id: "cd", title: "Starting soon", countdown },
      ],
    };
    const { slides, itemStarts } = buildPlaylistSlides(playlist, []);
    expect(slides.map((s) => s.kind)).toEqual(["text", "scripture", "scripture", "image", "video", "countdown"]);
    expect(itemStarts).toEqual([0, 1, 3, 4, 5]);
    expect(slides[0]).toMatchObject({ title: "Welcome", lines: ["Line 1", "Line 2"] });
    expect(slides[1]).toMatchObject({ label: "John 3:16 (1/2)", lines: ["a", "b"], footer: "John 3:16 (KJV)" });
    expect(slides[3]).toMatchObject({ mediaRef: "m1", fit: "cover", footer: "Notices" });
    expect(slides[4]).toMatchObject({ mediaRef: "m2", loop: true, muted: false });
    expect(slides[5]).toMatchObject({ title: "Starting soon", countdown });
  });

  it("tags every slide with the theme chosen for its item", () => {
    const playlist: Playlist = {
      id: "p1",
      name: "Sunday",
      items: [
        { kind: "song", id: "i1", songId: "s1" },
        { kind: "blank", id: "b1" },
      ],
    };
    const { slides } = buildPlaylistSlides(playlist, [song], {
      themeIdFor: (item) => (item.kind === "song" ? "song-theme" : "other"),
    });
    expect(slides.map((s) => s.themeId)).toEqual(["song-theme", "song-theme", "song-theme", "song-theme", "other"]);
  });

  it("adds the church CCLI licence to credits of CCLI songs only", () => {
    const playlist: Playlist = { id: "p", name: "P", items: [{ kind: "song", id: "i1", songId: "s1" }] };
    const withCcli = { ...song, ccliNumber: "99" };
    expect(buildPlaylistSlides(playlist, [withCcli], { ccliLicence: "555" }).slides[0].footer).toBe(
      "Test Song · CCLI Song #99 · CCLI Licence #555",
    );
    expect(buildPlaylistSlides(playlist, [song], { ccliLicence: "555" }).slides[0].footer).toBe("Test Song");
  });

  it("skips songs that are no longer in the library", () => {
    const playlist: Playlist = {
      id: "p1",
      name: "Sunday",
      items: [{ kind: "song", id: "i1", songId: "missing" }],
    };
    expect(buildPlaylistSlides(playlist, [song]).slides).toEqual([]);
  });
});

describe("splitScripture", () => {
  it("keeps short passages on one slide with their line breaks", () => {
    expect(splitScripture("1 The Lord is my shepherd;\n2 He maketh me")).toEqual(["1 The Lord is my shepherd;\n2 He maketh me"]);
  });

  it("splits long passages between sentences, never mid-sentence", () => {
    const sentence = "For God so loved the world that he gave his only Son.";
    const pages = splitScripture(Array(20).fill(sentence).join(" "), 200);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(200);
      expect(page.endsWith(".")).toBe(true);
    }
  });
});

describe("text, scripture and announcement slides", () => {
  it("splits text slides at --- and keeps the layout", () => {
    const playlist: Playlist = {
      id: "p",
      name: "",
      items: [{ kind: "text", id: "t", title: "Notices", body: "One\n---\nTwo" }],
    };
    const { slides } = buildPlaylistSlides(playlist, []);
    expect(slides.map((s) => s.rich?.body)).toEqual(["One", "Two"]);
    expect(slides[0].title).toBe("Notices");
    expect(slides[1].title).toBeUndefined();
    expect(slides[0].rich?.layout.valign).toBe("middle");
  });

  it("groups announcements four to a slide, or one each", () => {
    const entries = Array.from({ length: 5 }, (_, i) => ({ id: `e${i}`, icon: "bell" as const, title: `Event ${i}` }));
    const item = { kind: "announcements" as const, id: "a", heading: "This week", entries, accent: "#f00" };
    const together = buildPlaylistSlides({ id: "p", name: "", items: [{ ...item, layout: "together" }] }, []).slides;
    expect(together.map((s) => s.announcements?.entries.length)).toEqual([4, 1]);
    const single = buildPlaylistSlides({ id: "p", name: "", items: [{ ...item, layout: "single" }] }, []).slides;
    expect(single).toHaveLength(5);
    expect(single[2].label).toBe("Event 2");
  });

  it("puts as many announcements on a slide as asked, in the chosen columns", () => {
    const entries = Array.from({ length: 13 }, (_, i) => ({ id: `e${i}`, icon: "bell" as const, title: `Event ${i}` }));
    const item = { kind: "announcements" as const, id: "a", heading: "", entries, accent: "#f00", layout: "together" as const };
    const six = buildPlaylistSlides({ id: "p", name: "", items: [{ ...item, perSlide: 6, columns: 3 }] }, []).slides;
    expect(six.map((s) => s.announcements?.entries.length)).toEqual([6, 6, 1]);
    expect(six[0].announcements?.columns).toBe(3);
    // Never more than twelve on one slide.
    const many = buildPlaylistSlides({ id: "p", name: "", items: [{ ...item, perSlide: 50 }] }, []).slides;
    expect(many.map((s) => s.announcements?.entries.length)).toEqual([12, 1]);
  });

  it("makes one spotlight slide from the blocks that have something in them", () => {
    const block = (id: string, title = "", text = "", imageId?: string) => ({ id, title, text, imageId });
    const item = {
      kind: "spotlight" as const,
      id: "sp",
      title: "Coming up",
      blocks: [block("a", "Picnic", "Saturday"), block("b"), block("c", "", "", "img1")],
      seconds: 1,
      accent: "#f00",
      imageSide: "left" as const,
    };
    const { slides } = buildPlaylistSlides({ id: "p", name: "", items: [item] }, []);
    expect(slides).toHaveLength(1);
    expect(slides[0].kind).toBe("spotlight");
    expect(slides[0].spotlight?.blocks.map((b) => b.id)).toEqual(["a", "c"]);
    expect(slides[0].spotlight?.seconds).toBe(3);
    expect(slides[0].spotlight?.imageSide).toBe("left");
  });

  it("makes one service start slide with its countdown and groups", () => {
    const group = (name: string, title = "") => ({ id: name, name, icon: "bell" as const, entries: [{ id: `${name}-e`, icon: "bell" as const, title }] });
    const item = {
      kind: "servicestart" as const,
      id: "ss",
      title: "Service starts in",
      countdown: { mode: "duration" as const, seconds: 300, until: "10:30" },
      groups: [group("Prayer", "Prayer meeting"), group(""), group("Children")],
      seconds: 1,
      accent: "#f00",
    };
    const [slide, ...rest] = buildPlaylistSlides({ id: "p", name: "", items: [item] }, []).slides;
    expect(rest).toHaveLength(0);
    expect(slide.kind).toBe("servicestart");
    expect(slide.countdown?.seconds).toBe(300);
    // Empty groups are left out, and each group stays at least a few seconds.
    expect(slide.carousel?.groups.map((g) => g.name)).toEqual(["Prayer", "Children"]);
    expect(slide.carousel?.seconds).toBe(3);

    // No countdown: the end text gets a slide of its own, for Next to show.
    const manual = { ...item, countdown: { ...item.countdown, mode: "manual" as const, endText: " Welcome! " } };
    const slides = buildPlaylistSlides({ id: "p", name: "", items: [manual] }, []).slides;
    expect(slides.map((s) => [s.finale ?? false, s.label])).toEqual([[false, "Service starts in"], [true, "Welcome!"]]);
    // With no end text there is nothing to show after it.
    const quiet = { ...item, countdown: { ...item.countdown, mode: "manual" as const } };
    expect(buildPlaylistSlides({ id: "p", name: "", items: [quiet] }, []).slides).toHaveLength(1);
  });
});

describe("announcementColumns", () => {
  it("uses the chosen number, or what suits the number of notices", () => {
    expect([1, 2, 3, 4, 5, 6, 8, 9, 12].map((n) => announcementColumns(n))).toEqual([1, 2, 3, 2, 3, 3, 4, 3, 4]);
    expect(announcementColumns(6, 2)).toBe(2);
    expect(announcementColumns(2, 4)).toBe(2);
    expect(announcementColumns(5, 1)).toBe(1);
  });
});
describe("offering and contact slides", () => {
  it("make one slide each with their content", () => {
    const offering = {
      kind: "offering" as const,
      id: "o",
      title: "Offering",
      message: "Thank you",
      qr: "link" as const,
      link: "ourchurch.org/give",
      accent: "#f00",
    };
    const contact = {
      kind: "contact" as const,
      id: "c",
      title: "Stay connected",
      channels: { website: "ourchurch.org", instagram: "@ourchurch" },
      showLogo: true,
      websiteQr: true,
      accent: "#f00",
      themeId: "builtin-ocean",
    };
    const { slides } = buildPlaylistSlides({ id: "p", name: "", items: [offering, contact] }, []);
    expect(slides.map((s) => s.kind)).toEqual(["offering", "contact"]);
    expect(slides[0].offering).toMatchObject({ message: "Thank you", link: "ourchurch.org/give" });
    expect(slides[1].contact?.channels.instagram).toBe("@ourchurch");
    // Only the content is copied, not the item's own fields.
    expect(slides[1].contact).not.toHaveProperty("themeId");
    expect(slides[1].contact).not.toHaveProperty("kind");
  });
});

describe("hidden items, scripture titles and canvas colours", () => {
  const playlist = (items: Playlist["items"]): Playlist => ({ id: "p", name: "P", items });

  it("leaves hidden items out of the presentation", () => {
    const { slides, itemStarts } = buildPlaylistSlides(
      playlist([
        { kind: "text", id: "a", title: "A", body: "one" },
        { kind: "text", id: "b", title: "B", body: "two", hidden: true },
        { kind: "text", id: "c", title: "C", body: "three" },
      ]),
      [],
    );
    expect(slides.map((s) => s.key.split(":")[0])).toEqual(["a", "c"]);
    expect(itemStarts).toEqual([0, 1]);
  });

  it("shows an optional title on scripture slides", () => {
    const { slides } = buildPlaylistSlides(
      playlist([
        { kind: "scripture", id: "x", reference: "Psalm 23:1", title: " The Lord is my shepherd ", text: "I shall not want." },
        { kind: "scripture", id: "y", reference: "John 3:16", text: "For God so loved" },
      ]),
      [],
    );
    expect(slides[0].title).toBe("The Lord is my shepherd");
    expect(slides[1].title).toBeUndefined();
  });

  it("passes the canvas background colour to the slide", () => {
    const { slides } = buildPlaylistSlides(
      playlist([{ kind: "text", id: "t", body: "", canvas: { elements: [], background: "#123456" } }]),
      [],
    );
    expect(slides[0].canvasBackground).toBe("#123456");
  });

  it("carries an optional picture on scripture and offering slides, and ignores an empty one", () => {
    const picture = { mediaId: "m1", position: "left" as const, fit: "cover" as const, dim: 0.5 };
    const { slides } = buildPlaylistSlides(
      playlist([
        { kind: "scripture", id: "a", reference: "John 3:16", text: "For God so loved", picture },
        { kind: "scripture", id: "b", reference: "John 3:17", text: "For God sent", picture: { ...picture, mediaId: "" } },
        { kind: "offering", id: "c", title: "Offering", message: "Give", qr: "none", accent: "#fff", picture },
      ]),
      [],
    );
    expect(slides[0].picture).toEqual(picture);
    expect(slides[1].picture).toBeUndefined();
    expect(slides[2].picture).toEqual(picture);
  });
});
