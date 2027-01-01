import { describe, expect, it } from "vitest";
import { guessMediaType } from "./mediaType";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("guessing a file's type", () => {
  it("knows pictures, videos and fonts by their first bytes", () => {
    expect(guessMediaType(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(guessMediaType(bytes([0x89], "PNG\r\n"))).toBe("image/png");
    expect(guessMediaType(bytes("GIF89a"))).toBe("image/gif");
    expect(guessMediaType(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("image/webp");
    expect(guessMediaType(bytes([0, 0, 0, 0x18], "ftypmp42"))).toBe("video/mp4");
    expect(guessMediaType(bytes([0, 0, 0, 0x14], "ftypqt  "))).toBe("video/quicktime");
    expect(guessMediaType(bytes([0x1a, 0x45, 0xdf, 0xa3]))).toBe("video/webm");
    expect(guessMediaType(bytes('  <?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg">'))).toBe("image/svg+xml");
    expect(guessMediaType(bytes("wOF2"))).toBe("font/woff2");
  });

  it("recognises MP3", () => {
    expect(guessMediaType(bytes("ID3", [4, 0]))).toBe("audio/mpeg");
    expect(guessMediaType(bytes([0xff, 0xfb, 0x90]))).toBe("audio/mpeg");
    expect(guessMediaType(bytes("????"), "x.mp3")).toBe("audio/mpeg");
    expect(guessMediaType(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });

  it("falls back on the name, and says nothing when it can't tell", () => {
    expect(guessMediaType(bytes("????"), "Cross.JPG")).toBe("image/jpeg");
    expect(guessMediaType(bytes("????"), "notes.txt")).toBe("");
    expect(guessMediaType(bytes("hello"))).toBe("");
  });
});
