// Joining the pieces of a song's music into one track, so the joins are exact and one player can
// play, pause and speed up the whole song.

export interface Decoded {
  sampleRate: number;
  channels: Float32Array[];
}

/** Longest track we will make (seconds), so a damaged package can't use up the computer's memory. */
const MAX_SECONDS = 30 * 60;

/** One stereo track with each piece at its start time (seconds). Pieces that overlap are added together. */
export function mixPieces(pieces: { start: number; audio: Decoded }[]): Decoded {
  const sampleRate = pieces[0]?.audio.sampleRate ?? 44_100;
  const placed = pieces.map(({ start, audio }) => ({ at: Math.round(start * sampleRate), audio }));
  const length = Math.max(0, ...placed.map(({ at, audio }) => at + audio.channels[0].length));
  if (length > MAX_SECONDS * sampleRate) throw new RangeError("The music is too long");
  const channels = [0, 1].map((side) => {
    const out = new Float32Array(length);
    for (const { at, audio } of placed) {
      const source = audio.channels[side] ?? audio.channels[0];
      for (let i = 0; i < source.length; i++) out[at + i] += source[i];
    }
    for (let i = 0; i < length; i++) out[i] = Math.min(1, Math.max(-1, out[i]));
    return out;
  });
  return { sampleRate, channels };
}

/** A 16-bit WAV file. */
export function encodeWav({ sampleRate, channels }: Decoded): Uint8Array<ArrayBuffer> {
  const HEADER = 44;
  const frame = channels.length * 2;
  const size = channels[0].length * frame;
  const view = new DataView(new ArrayBuffer(HEADER + size));
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, HEADER - 8 + size, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * frame, true);
  view.setUint16(32, frame, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, size, true);
  channels.forEach((samples, c) => {
    for (let i = 0; i < samples.length; i++) view.setInt16(HEADER + i * frame + c * 2, Math.round(samples[i] * 32_767), true);
  });
  return new Uint8Array(view.buffer);
}
