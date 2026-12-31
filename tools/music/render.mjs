// Playing the notes with recordings of real instruments, and mixing them. Needs ffmpeg.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomFrom } from "./arrange.mjs";

export const RATE = 44_100;
const RAW = ["-f", "f32le", "-ar", String(RATE), "-ac", "2"];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** The last bit of every file fades to nothing, so it never ends with a click. */
const END_FADE = 0.3;
const FINAL_FADE = 3;
/** The most a recording is moved up or down, in semitones. Further than this it sounds unnatural. */
const MAX_SHIFT = 5;

const samplesOf = (buffer) => new Float32Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length));
const bytesOf = (samples) => Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
const ffmpeg = (args, input) => execFileSync("ffmpeg", ["-v", "error", ...args], { input, maxBuffer: 1 << 29 });

/** Any audio file (or its bytes) as stereo samples. */
export const decodeAudio = (file) =>
  samplesOf(typeof file === "string" ? ffmpeg(["-i", file, ...RAW, "-"]) : ffmpeg(["-i", "pipe:0", ...RAW, "-"], file));

// ---- Instruments ----

/** How far a recording is from the note in its name, in cents, and how sure we are (0 to 1). */
function tuning(x, pitch) {
  const from = Math.floor(RATE * 1.2);
  const N = 8192;
  const mono = Float32Array.from({ length: N * 2 }, (_, i) => (x[2 * (from + i)] ?? 0) + (x[2 * (from + i) + 1] ?? 0));
  const hz = 440 * 2 ** ((pitch - 69) / 12);
  let best = { cents: 0, sure: -1 };
  for (let cents = -150; cents <= 150; cents += 5) {
    const lag = RATE / (hz * 2 ** (cents / 1200));
    const whole = Math.floor(lag);
    const part = lag - whole;
    let [match, a, b] = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const y = mono[i + whole] * (1 - part) + mono[i + whole + 1] * part;
      match += mono[i] * y;
      a += mono[i] ** 2;
      b += y * y;
    }
    const sure = match / (Math.sqrt(a * b) || 1);
    if (sure > best.sure) best = { cents, sure };
  }
  return best;
}

function recording(file, pitch, isPiano) {
  const x = decodeAudio(file);
  const peak = x.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const first = x.findIndex((v) => Math.abs(v) >= peak * (isPiano ? 0.02 : 0.06));
  const start = Math.max(0, (first >> 1) - Math.floor(RATE * 0.003));
  const { cents, sure } = tuning(x, pitch);
  if (Math.abs(cents) > 60 || sure < 0.8) throw new Error(`${file} does not sound like the note in its name (${cents} cents, ${sure.toFixed(2)})`);
  if (isPiano) return { pitch, x, start, tune: 0, level: 1 };
  // Bring every string recording to the same loudness.
  const [a, z] = [Math.floor(start + RATE * 0.4), Math.min(x.length / 2, Math.floor(start + RATE * 3.4))];
  let energy = 0;
  for (let i = 2 * a; i < 2 * z; i++) energy += x[i] ** 2;
  return { pitch, x, start, tune: cents, level: 0.06 / Math.sqrt(energy / (2 * (z - a))) };
}

/** The recordings in `folder`/piano and `folder`/strings (see README.md for which files). */
export function loadInstruments(folder) {
  const bank = { piano: [], cello: [], viola: [], violin: [] };
  const note = (letter, sharp, octave) => LETTER[letter] + (sharp ? 1 : 0) + 12 * octave;
  for (const file of readdirSync(join(folder, "piano"))) {
    const m = file.match(/^([A-G])(#?)(\d)v\d+\.flac$/);
    if (m) bank.piano.push(recording(join(folder, "piano", file), note(m[1], m[2], +m[3] + 1), true));
  }
  for (const file of readdirSync(join(folder, "strings"))) {
    // The second take of a note ("_v1_2") isn't used. This library counts octaves one lower than usual.
    const m = file.match(/_([A-G])(#?)(\d)_v1(_1)?\.wav$/);
    if (!m) continue;
    const instrument = file.startsWith("Vln") ? "violin" : file.startsWith("Viola") ? "viola" : "cello";
    bank[instrument].push(recording(join(folder, "strings", file), note(m[1], m[2], +m[3] + 2), false));
  }
  for (const [name, list] of Object.entries(bank)) if (list.length === 0) throw new Error(`No ${name} recordings in ${folder}`);
  return bank;
}

// ---- Playing ----

function play(notes, listFor, seconds, attack, release) {
  const out = new Float32Array(Math.ceil(seconds * RATE) * 2);
  for (const n of notes) {
    const s = listFor(n).reduce((a, b) => (Math.abs(b.pitch - n.pitch) < Math.abs(a.pitch - n.pitch) ? b : a));
    if (Math.abs(s.pitch - n.pitch) > MAX_SHIFT) throw new Error(`No recording close enough to note ${n.pitch}`);
    const speed = 2 ** ((n.pitch - s.pitch) / 12 - s.tune / 1200);
    const at = Math.floor(n.start * RATE);
    const held = Math.floor((n.end - n.start) * RATE);
    const fade = Math.floor((n.release ?? release) * RATE);
    const rise = attack * RATE;
    for (let i = 0; i < held + fade; i++) {
      const pos = s.start + i * speed;
      const k = Math.floor(pos);
      const j = 2 * (at + i);
      if (2 * k + 3 >= s.x.length || j + 1 >= out.length) break;
      let gain = n.gain * s.level;
      if (i < rise) gain *= Math.sin((i / rise) * (Math.PI / 2));
      if (i > held) gain *= Math.cos(((i - held) / fade) * (Math.PI / 2)) ** 2;
      // Fade before the recording itself runs out.
      gain *= Math.min(1, (s.x.length - 2 * k) / RATE);
      const part = pos - k;
      out[j] += (s.x[2 * k] * (1 - part) + s.x[2 * k + 2] * part) * gain;
      out[j + 1] += (s.x[2 * k + 1] * (1 - part) + s.x[2 * k + 3] * part) * gain;
    }
  }
  return out;
}

/** The echo of a small hall. */
function hall() {
  const random = randomFrom(11);
  const ir = new Float32Array(Math.floor(RATE * 2.4) * 2);
  let [l, r, energy] = [0, 0, 0];
  for (let i = 0; i < ir.length / 2; i++) {
    const t = i / RATE;
    const level = t < 0.018 ? 0 : Math.exp(-t * 3.1);
    const bright = 0.55 * Math.exp(-t * 1.2) + 0.08;
    l += bright * (random() - l);
    r += bright * (random() - r);
    ir[2 * i] = l * level;
    ir[2 * i + 1] = r * level;
    energy += ir[2 * i] ** 2 + ir[2 * i + 1] ** 2;
  }
  return ir.map((v) => v / Math.sqrt(energy / 2));
}

// Nothing here reacts to how loud the music is (no compressor or limiter): that would treat the end
// of one piece and the start of the next differently, and the join would be heard.
const MIX = [
  "[2]asplit[h1][h2]",
  "[0]highpass=f=35,equalizer=f=3200:t=q:w=0.9:g=-1.5,asplit[p][p2]",
  "[1]volume=0.40,highpass=f=70,lowpass=f=7500,asplit[s][s2]",
  "[p2][h1]afir=irnorm=-1:dry=1:wet=1,volume=0.16[pw]",
  "[s2][h2]afir=irnorm=-1:dry=1:wet=1,volume=0.32[sw]",
  "[p][pw][s][sw]amix=inputs=4:normalize=0[out]",
].join(";");

/** Plays and mixes pieces (from arrange.mjs). Returns the stereo samples of each. */
export function renderPieces(pieces, bank) {
  const folder = mkdtempSync(join(tmpdir(), "hymn-"));
  try {
    const file = (name) => join(folder, name);
    writeFileSync(file("hall"), bytesOf(hall()));
    return pieces.map((piece) => {
      writeFileSync(file("piano"), bytesOf(play(piece.piano, () => bank.piano, piece.seconds, 0.002, 0.3)));
      writeFileSync(file("strings"), bytesOf(play(piece.strings, (n) => bank[n.instrument], piece.seconds, 0.18, 0.4)));
      ffmpeg(["-y", ...["piano", "strings", "hall"].flatMap((n) => [...RAW, "-i", file(n)]), "-filter_complex", MIX, "-map", "[out]", ...RAW, file("out")]);
      const x = samplesOf(readFileSync(file("out"))).slice(0, Math.ceil(piece.seconds * RATE) * 2);
      const fade = Math.floor((piece.part === "final" ? FINAL_FADE : END_FADE) * RATE);
      const frames = x.length / 2;
      for (let i = frames - fade; i < frames; i++) for (const c of [0, 1]) x[2 * i + c] *= (frames - i) / fade;
      return x;
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Pieces put together as the app does it, each starting when the one before has run its `length`. */
export function joinPieces(parts) {
  let start = 0;
  const placed = parts.map(({ x, length }) => {
    const at = Math.round(start * RATE) * 2;
    start += length;
    return { x, at };
  });
  const out = new Float32Array(Math.max(...placed.map(({ x, at }) => at + x.length)));
  for (const { x, at } of placed) for (let i = 0; i < x.length; i++) out[at + i] += x[i];
  return out;
}

/** { loudness (LUFS), peak (dB, true peak) } */
export function measure(samples) {
  const { stderr } = spawnSync("ffmpeg", ["-hide_banner", ...RAW, "-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"], { input: bytesOf(samples), maxBuffer: 1 << 29 });
  const summary = stderr.toString().split("Summary:").at(-1);
  const value = (pattern) => Number(summary.match(pattern)?.[1]);
  const result = { loudness: value(/I:\s+(-?[\d.]+) LUFS/), peak: value(/Peak:\s+(-?[\d.]+) dBFS/) };
  if (!Number.isFinite(result.loudness) || !Number.isFinite(result.peak)) throw new Error("ffmpeg could not measure the loudness");
  return result;
}

export const louder = (samples, db) => samples.map((v) => v * 10 ** (db / 20));

/** Written to a file, not a pipe: only then does ffmpeg note the encoder's padding, so players can skip it. */
export function toMp3(samples) {
  const folder = mkdtempSync(join(tmpdir(), "hymn-"));
  try {
    const file = join(folder, "out.mp3");
    ffmpeg([...RAW, "-i", "pipe:0", "-b:a", "160k", "-map_metadata", "-1", file], bytesOf(samples));
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
