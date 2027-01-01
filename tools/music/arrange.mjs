// Turning a score into the notes each piece of music plays, and the times of its slide changes.
//
// The melody, bass and chords come from the score's own four voices. This adds the playing: flowing
// eighth notes, pedalling, a small breath between phrases, held strings, and a slow close.

import { melodyOf, pagesOf, wordBeats } from "./score.mjs";

const STEP = 1 / 48;
/** Seconds of quiet before the first note. */
const LEAD_IN = 0.6;
/** Notes and echo ring on for this long after a piece, over the start of the next one. By then they are below -88 dB. */
const TAIL = 2.5;
/** The last chord rings for this long. */
const END_RING = 7;
const INTRO_LEVEL = 0.86;
/** Pulses counted before each verse (in 6/8 a pulse is three eighths). Its first slide comes up on the first of them. */
const COUNT_IN = 3;

/** The highest note the piano recordings reach (A5, moved up by five semitones). */
const TOP_NOTE = 86;
/** At the end of the hymn, the last note is written at least this long. */
const LAST_NOTE = 4;
/**
 * For each meter: beats (quarter notes) in a bar, beats the pedal is held, beats in a pulse, and which of the
 * middle notes each eighth note plays (the lowest is 0). The first eighth is left out: the melody and bass play there.
 */
const METERS = {
  "3/4": { bar: 3, pedal: 3, pulse: 1, flow: [0, 0, 1, 2, 1, 0] },
  "4/4": { bar: 4, pedal: 2, pulse: 1, flow: [0, 0, 1, 0, 2, 0, 1, 0] },
  "6/8": { bar: 3, pedal: 1.5, pulse: 1.5, flow: [0, 0, 1, 2, 1, 0] },
};

/** How full each verse sounds. strings: [voice, instrument, level]. */
const STYLES = {
  piano: { level: 0.92, strings: [] },
  "soft-strings": { level: 0.96, strings: [["S2V2", "cello", 0.75], ["S2V1", "viola", 0.6], ["S1V2", "violin", 0.5]] },
  full: {
    level: 1.12,
    octave: true,
    low: true,
    strings: [["S2V2", "cello", 0.9], ["S2V1", "viola", 0.75], ["S1V2", "violin", 0.6], ["S1V1", "violin", 0.62]],
  },
};

/** Always the same "random" numbers, so building a package twice gives the same audio. */
export function randomFrom(seed) {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
}

/** Seconds from beat `from` to a beat up to `to`, with a small breath per phrase and, at the end, a slow close. */
function timing({ tempo, phraseBeats, phraseFrom = 0 }, from, to, ending) {
  const times = [0];
  for (let i = 1; i <= Math.round((to - from) / STEP); i++) {
    const beat = from + i * STEP;
    const phase = (beat - phraseFrom + phraseBeats) % phraseBeats;
    const breath = phaseBreath(phase, phraseBeats);
    const left = to - beat;
    const slowing = ending && left < 9 ? 0.62 + 0.38 * (left / 9) : 1;
    times.push(times[i - 1] + (60 / tempo / (breath * slowing)) * STEP);
  }
  return (beat) => {
    const x = Math.min((beat - from) / STEP, times.length - 1);
    const i = Math.min(Math.floor(x + 1e-9), times.length - 2);
    return times[i] + (times[i + 1] - times[i]) * (x - i);
  };
}

function phaseBreath(phase, phraseBeats) {
  const into = phase - (phraseBeats - 1.5);
  return into > 0 ? 1 - 0.07 * Math.sin((into / 1.5) * Math.PI) : 1;
}

/** Short bass notes repeated on one pitch, joined until the pedal changes, so the bass keeps sounding under quick words. */
function steadyBass(notes, pickup, held) {
  const steady = [];
  for (const n of notes) {
    const last = steady.at(-1);
    const onPedal = Math.abs((n.beat - pickup) % held) < 1e-6;
    if (n.beats < 1 && last?.short && last.pitch === n.pitch && !onPedal) last.beats += n.beats;
    else steady.push({ ...n, short: n.beats < 1 });
  }
  return steady;
}

function playPart(score, hymn, { from, to, style, level = style.level, ending = false, leadIn = 0, random }) {
  const { voices } = score;
  const { bar, pedal: held, pulse, flow } = METERS[hymn.meter];
  const { pickup = 1, phraseFrom = 0, phraseBeats } = hymn;
  const T = ((time) => (beat) => leadIn + time(beat))(timing(hymn, from, to, ending));
  const within = (n) => n.beat >= from && n.beat < to;
  const swell = (beat) => 0.86 + 0.2 * Math.sin(((((beat - phraseFrom + phraseBeats) % phraseBeats) + 0.5) / (phraseBeats + 0.5)) * Math.PI);
  const sounding = (voice, beat) => voices[voice].find((n) => beat >= n.beat - 1e-6 && beat < n.beat + n.beats - 1e-6)?.pitch;

  // The pedal changes on every barline (in 4/4, twice a bar) and whenever the bass moves.
  const pedal = new Set();
  for (const n of voices.S2V2) if (within(n) && n.beats >= 1) pedal.add(n.beat);
  for (let b = pickup; b < to; b += held) if (b >= from) pedal.add(b);
  const lifts = [...pedal].sort((a, b) => a - b);
  const lift = (beat) => lifts.find((x) => x > beat + 1e-6) ?? to;

  const piano = [];
  const press = (pitch, beat, length, gain, late = 0) =>
    piano.push({
      pitch,
      start: Math.max(0, T(beat) + late + random() * 0.006),
      end: T(Math.min(to, Math.max(beat + length, lift(beat)))) + 0.04,
      gain: gain * level * swell(beat) * (1 + random() * 0.05),
    });

  for (const n of voices.S1V1.filter(within)) {
    press(n.pitch, n.beat, n.beats, n.beats < 1 ? 0.84 : 1, 0.008);
    if (style.octave && n.beats >= 1 && n.pitch + 12 <= TOP_NOTE) press(n.pitch + 12, n.beat, n.beats, 0.3, 0.016);
  }
  for (const n of steadyBass(voices.S2V2.filter(within), pickup, held)) {
    if (n.beats < 1) continue;
    press(n.pitch, n.beat, n.beats, 0.62);
    if (style.low && n.beats >= 2 && n.pitch - 12 >= 31) press(n.pitch - 12, n.beat, n.beats, 0.4);
  }
  // Flowing eighth notes from the tenor and alto, always under the melody.
  for (let beat = Math.max(pickup, from); beat < to - 1e-6; beat += 0.5) {
    const slot = Math.round(((beat - pickup) % bar) * 2);
    if (slot === 0 || (ending && beat >= to - 0.5)) continue;
    const melody = sounding("S1V1", beat);
    const bass = sounding("S2V2", beat);
    const pool = [...new Set([sounding("S2V1", beat), sounding("S1V2", beat), bass + 12])].filter((p) => p < melody && p > bass).sort((a, b) => a - b);
    if (pool.length === 0) continue;
    const pitch = pool[flow[slot] % pool.length];
    if (piano.some((n) => n.pitch === pitch && Math.abs(n.start - T(beat)) < 0.05)) continue;
    press(pitch, beat, 0.5, slot % (pulse * 2) ? 0.36 : 0.44);
  }

  const strings = [];
  for (const [voice, instrument, gain] of style.strings) {
    // Repeated notes are joined, so the strings hold.
    const joined = [];
    for (const n of voices[voice].filter(within)) {
      const last = joined.at(-1);
      if (last?.pitch === n.pitch && last.beats + n.beats <= 6) last.beats += n.beats;
      else joined.push({ ...n });
    }
    for (const n of joined) {
      const final = ending && n.beat + n.beats >= to;
      strings.push({
        instrument,
        pitch: n.pitch,
        start: Math.max(0, T(n.beat) - 0.07 + random() * 0.012),
        end: T(Math.min(to, n.beat + n.beats)) + (final ? 3.2 : 0),
        gain: gain * swell(n.beat) * (n.beats < 1 ? 0.8 : 1),
        release: final ? 2.6 : 0.4,
      });
    }
  }

  const length = T(to);
  if (ending)
    hymn.finalChord.forEach((pitch, i) =>
      piano.push({ pitch, start: T(to - 0.5) + 0.12 + i * 0.075, end: length + 6, gain: ((0.5 - i * 0.02) * level) / STYLES.full.level }),
    );
  return { piano, strings, length: ending ? length + END_RING : length, seconds: length + (ending ? END_RING : TAIL), T };
}

/** The score with every voice's last note held for some more beats, so there is time to breathe between verses. */
function holdLast(score, more) {
  const held = ([id, notes]) => [id, notes.map((n, i) => (i === notes.length - 1 ? { ...n, beats: n.beats + more } : n))];
  return { ...score, beats: score.beats + more, voices: Object.fromEntries(Object.entries(score.voices).map(held)) };
}

/**
 * Every piece of a hymn's music: { name, verse?, part, length, seconds, cues, words?, count?, piano, strings }.
 * `words` says when each word is sung, and `count` (on a verse's body) the beats counted before it.
 * `length` is when the next piece starts; `seconds` how long the file is.
 */
export function arrange(written, hymn) {
  if (!METERS[hymn.meter]) throw new Error(`${hymn.title}: a hymn in ${hymn.meter} can't be arranged yet`);
  const score = holdLast(written, hymn.hold ?? 0);
  const { beats } = score;
  const { closeFrom, lead } = hymn;
  const lastBeat = score.voices.S1V1.at(-1).beat;
  const end = Math.min(beats, Math.max(written.beats, lastBeat + LAST_NOTE));
  const singing = (verse) => ({ ...score, voices: { ...score.voices, S1V1: melodyOf(score, verse) } });
  const { pulse } = METERS[hymn.meter];
  const countIn = COUNT_IN * pulse;
  const random = randomFrom(7);
  const pieces = [
    { name: "intro", part: "intro", cues: [], ...playPart(singing(hymn.verses[0]), hymn, { from: closeFrom, to: beats, style: STYLES.piano, level: INTRO_LEVEL, leadIn: LEAD_IN, random }) },
  ];
  for (const verse of hymn.verses) {
    const style = STYLES[verse.style];
    if (!style) throw new Error(`${verse.label}: unknown style "${verse.style}"`);
    const sung = wordBeats(score.syllables, verse, hymn.verses);
    const starts = sung.filter((w) => w.word === 0).map((w) => w.beat);
    // What leads into a verse is the intro or a close: the same last beats, played at the same pace.
    const before = timing(hymn, closeFrom, beats, false);
    const count = Array.from({ length: COUNT_IN }, (_, i) => round(before(beats - countIn + i * pulse) - before(beats)));
    const parts = { body: [0, closeFrom, false], close: [closeFrom, beats, false], final: [closeFrom, end, true] };
    for (const [part, [from, to, ending]] of Object.entries(parts)) {
      const played = playPart(singing(verse), hymn, { from, to, style, ending, random });
      const cues = starts.flatMap((beat, page) => (beat >= from && beat < to ? [{ page, at: page === 0 ? count[0] : round(played.T(beat) - lead) }] : []));
      const words = sung.flatMap(({ page, word, beat }, i) => {
        if (beat < from || beat >= to) return [];
        const next = sung[i + 1];
        // The last word on a slide ends when the slide leaves: for the next one, or for the next verse's count.
        const until = !next ? played.T(ending ? to : beats - countIn) : played.T(next.beat) - (next.page === page ? 0 : lead);
        if (until <= played.T(beat)) {
          const text = pagesOf(verse)[page][word];
          throw new Error(`${verse.label}: the note of "${text}" is too short: the next slide comes up before it is sung. The last note of a verse needs more than ${countIn} beats`);
        }
        return [{ page, word, at: round(played.T(beat)), end: round(until) }];
      });
      pieces.push({ name: `${verse.id} ${part}`, verse: verse.id, part, cues, words, ...(part === "body" ? { count } : {}), ...played });
    }
  }
  return pieces.map(({ T: _T, length, ...piece }) => ({ ...piece, length: round(length) }));
}

/** To the millisecond. */
const round = (seconds) => Math.round(seconds * 1000) / 1000;
