import { describe, expect, it } from "vitest";
import { encodeWav, mixPieces, type Decoded } from "./musicTrack";

const RATE = 1000;
const tone = (value: number, seconds = 1, channels = 2): Decoded => ({
  sampleRate: RATE,
  channels: Array.from({ length: channels }, () => new Float32Array(seconds * RATE).fill(value)),
});

describe("mixPieces", () => {
  it("overlaps pieces", () => {
    const { sampleRate, channels } = mixPieces([{ start: 0, audio: tone(0.25) }, { start: 0.5, audio: tone(0.25) }]);
    expect(sampleRate).toBe(RATE);
    expect(channels).toHaveLength(2);
    expect(channels[0]).toHaveLength(1500);
    expect([channels[0][100], channels[0][700], channels[1][1400]]).toEqual([0.25, 0.5, 0.25]);
  });

  it("never goes past full volume", () => {
    const loud = mixPieces([{ start: 0, audio: tone(0.8) }, { start: 0, audio: tone(0.8) }]);
    const low = mixPieces([{ start: 0, audio: tone(-0.8) }, { start: 0, audio: tone(-0.8) }]);
    expect([loud.channels[0][0], low.channels[0][0]]).toEqual([1, -1]);
  });

  it("plays a mono piece on both sides", () => {
    expect(mixPieces([{ start: 0, audio: tone(0.5, 1, 1) }]).channels.map((c) => c[10])).toEqual([0.5, 0.5]);
  });
});

describe("a track that is far too long", () => {
  it("is refused before any memory is set aside for it", () => {
    expect(() => mixPieces([{ start: 0, audio: tone(0.1) }, { start: 1e9, audio: tone(0.1) }])).toThrow(/too long/);
  });
});

describe("encodeWav", () => {
  it("writes a WAV header", () => {
    const bytes = encodeWav({ sampleRate: RATE, channels: [new Float32Array([1, 0]), new Float32Array([-1, 0])] });
    const text = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
    const view = new DataView(bytes.buffer);
    expect([text(0), text(8), text(36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(view.getUint32(40, true)).toBe(bytes.length - 44);
    expect(view.getUint32(24, true)).toBe(RATE);
    expect([view.getInt16(44, true), view.getInt16(46, true)]).toEqual([32767, -32767]);
  });
});
