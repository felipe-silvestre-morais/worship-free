import { describe, expect, it } from "vitest";
import { detectParts, htmlToLyrics, pastedLyrics, tagBlockAt } from "./songParts";

/** Run tagBlockAt with the cursor where "|" is. */
function tag(withCursor: string, type: Parameters<typeof tagBlockAt>[2]) {
  const caret = withCursor.indexOf("|");
  const { text, caret: after } = tagBlockAt(withCursor.replace("|", ""), caret, type);
  return text.slice(0, after) + "|" + text.slice(after);
}

describe("tagBlockAt", () => {
  it("adds a heading above an untagged block, wherever the cursor is in it", () => {
    expect(tag("a\nb|\n\nc\nd", "verse")).toBe("[Verse 1]\na\nb|\n\nc\nd");
    expect(tag("[Verse 1]\na\n\nc\nd|", "chorus")).toBe("[Verse 1]\na\n\n[Chorus]\nc\nd|");
  });

  it("replaces the heading of a block that has one", () => {
    expect(tag("[Verse 1]\na\n\n[Verse 2]\nb|", "chorus")).toBe("[Verse 1]\na\n\n[Chorus]\nb|");
    expect(tag("[Ver|se 1]\na", "bridge")).toBe("[Bri|dge]\na");
  });

  it("keeps the heading when the type is the same", () => {
    expect(tag("[Verse 2]\na|", "verse")).toBe("[Verse 2]\na|");
  });

  it("treats a heading followed by a blank line as the block's heading", () => {
    expect(tag("[Verse 1]\n\na|", "chorus")).toBe("[Chorus]\n\na|");
  });

  it("tags the block below when the cursor is on a blank line", () => {
    expect(tag("a\n|\nb", "chorus")).toBe("a\n|\n[Chorus]\nb");
  });

  it("adds a new part at the cursor below the last block", () => {
    expect(tag("[Verse 1]\na\n\n|", "chorus")).toBe("[Verse 1]\na\n\n[Chorus]\n|");
    expect(tag("|", "verse")).toBe("[Verse 1]\n|");
  });

  it("renumbers later verses that would clash", () => {
    expect(tag("[Verse 1]\na\n\nb|\n\n[Verse 2]\nc\n\n[Verse 3]\nd", "verse")).toBe(
      "[Verse 1]\na\n\n[Verse 2]\nb|\n\n[Verse 3]\nc\n\n[Verse 4]\nd",
    );
  });
});

describe("detectParts", () => {
  it("finds the chorus by repetition and keeps the pasted order as the sequence", () => {
    const pasted = "v1a\nv1b\n\nca\ncb\n\nv2a\nv2b\n\nca\ncb\n\nbr\n\nca\ncb\n\nca\ncb";
    expect(detectParts(pasted)).toEqual({
      text: "[Verse 1]\nv1a\nv1b\n\n[Chorus]\nca\ncb\n\n[Verse 2]\nv2a\nv2b\n\n[Verse 3]\nbr",
      sequence: ["V1", "C", "V2", "C", "V3", "C", "C"],
    });
  });

  it("leaves the sequence empty when it is the usual order", () => {
    expect(detectParts("a\n\nhallelujah\n\nb\n\nhallelujah").sequence).toEqual([]);
    expect(detectParts("a\n\nb\n\nc")).toEqual({ text: "[Verse 1]\na\n\n[Verse 2]\nb\n\n[Verse 3]\nc", sequence: [] });
  });

  it("matches repeats loosely (case, punctuation)", () => {
    const { text } = detectParts("v\n\nHoly, holy!\n\nw\n\nholy holy");
    expect(text).toBe("[Verse 1]\nv\n\n[Chorus]\nHoly, holy!\n\n[Verse 2]\nw");
  });

  it("reads plain heading lines and repeat references", () => {
    const pasted = "VERSE 1:\na\nb\n(Chorus)\nc\nd\nVerse 2\ne\nChorus\n\nBridge x2\nf\nChorus";
    expect(detectParts(pasted)).toEqual({
      text: "[Verse 1]\na\nb\n\n[Chorus]\nc\nd\n\n[Verse 2]\ne\n\n[Bridge]\nf",
      sequence: ["V1", "C", "V2", "C", "B", "B", "C"],
    });
  });

  it("does not mistake one-word lyric lines for headings", () => {
    expect(detectParts("O\nlove that will not let me go").text).toBe("[Verse 1]\nO\nlove that will not let me go");
  });

  it("joins a chorus pasted as two stanzas", () => {
    const { text, sequence } = detectParts("one\n\nholy\n\nworthy\n\ntwo\n\nholy\n\nworthy");
    expect(text).toBe("[Verse 1]\none\n\n[Chorus]\nholy\n\nworthy\n\n[Verse 2]\ntwo");
    expect(sequence).toEqual([]);
  });

  it("finds a pre-chorus and a bridge", () => {
    const { text } = detectParts("one\n\nrise\n\nholy\n\ntwo\n\nrise\n\nholy\n\nholy\n\nworthy\n\nworthy\n\nholy");
    expect(text).toBe("[Verse 1]\none\n\n[Pre-chorus]\nrise\n\n[Chorus]\nholy\n\n[Verse 2]\ntwo\n\n[Bridge]\nworthy");
  });

  it("keeps parts that already have headings", () => {
    const { text } = detectParts("[Verse 1]\na\n\nslide two\n\n[Chorus]\nc");
    expect(text).toBe("[Verse 1]\na\n\nslide two\n\n[Chorus]\nc");
  });
});

describe("pasting", () => {
  it("turns paragraphs into stanzas and <br> into lines", () => {
    expect(htmlToLyrics("<p>a<br>b</p><p>c&nbsp;d<br/>e</p>")).toBe("a\nb\n\nc d\ne");
  });

  it("treats one div per line as lines, and empty blocks as blank lines", () => {
    expect(htmlToLyrics("<div>a</div><div>b</div><div><br></div><div>c</div>")).toBe("a\nb\n\nc");
    expect(htmlToLyrics("<div>a<br><br>b</div>")).toBe("a\n\nb");
  });

  it("uses the HTML only when it has the stanza breaks the plain text lost", () => {
    const html = "<!--StartFragment--><p>a<br>b</p><p>c</p><!--EndFragment-->";
    expect(pastedLyrics("a\nb\nc", html)).toBe("a\nb\n\nc");
    expect(pastedLyrics("a\nb\n\nc", html)).toBe("a\nb\n\nc");
    expect(pastedLyrics("a\nb\nc", undefined)).toBe("a\nb\nc");
    expect(pastedLyrics("something else", html)).toBe("something else");
  });
});
