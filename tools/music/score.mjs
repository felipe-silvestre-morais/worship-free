// Reading a hymn's score (ABC, four voices, as in the Open Hymnal Project) and its rights record.

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARPS = "FCGDAEB";
/** Sharps (+) or flats (-) in each major key. */
const KEYS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5 };

/** Semitones the key adds to a letter: F is sharp in G major. */
function keyShift(key) {
  const count = KEYS[key];
  if (count === undefined) throw new Error(`Key ${key} is not supported yet`);
  const changed = count > 0 ? SHARPS.slice(0, count) : [...SHARPS].reverse().join("").slice(0, -count);
  return (letter) => (changed.includes(letter) ? Math.sign(count) : 0);
}

/** `bar` keeps the sharps, flats and naturals written so far in this bar. */
function notesIn(text, shift, bar) {
  const plain = text.replace(/\[Q:[^\]]*\]/g, "").replace(/![^!]*!/g, "").replace(/\.\(/g, " ").replace(/[():\]]/g, " ").replace(/\|/g, " | ");
  const notes = [];
  for (const token of plain.match(/\S+/g) ?? []) {
    if (token === "|") {
      bar.clear();
      continue;
    }
    // Notes may be written together, e.g. "B/G/". Anything else (rests, chords) is refused.
    const parts = [...token.matchAll(/([\^_=]?)([A-Ga-g])([,']*)(\d*)(\/{0,2})(\d*)(\.?-)?/g)];
    if (parts.map((m) => m[0]).join("") !== token) throw new Error(`Can't read "${token}" in the score`);
    for (const [, sign, letter, octaves, top, slash, bottom, tie] of parts) {
      const upper = letter.toUpperCase();
      if (sign) bar.set(letter + octaves, { "^": 1, _: -1, "=": 0 }[sign]);
      let pitch = 60 + STEP[upper] + (bar.get(letter + octaves) ?? shift(upper)) + (letter === upper ? 0 : 12);
      for (const o of octaves) pitch += o === "," ? -12 : 12;
      notes.push({ pitch, beats: Number(top || 1) / (slash ? Number(bottom || 2 * slash.length) : 1), tie });
    }
  }
  return notes;
}

/**
 * { voices: { S1V1: [{ pitch, beat, beats }], … }, beats, syllables: [{ verse, text, beat }] }
 * Pitches are MIDI numbers. Tied notes are one note. A syllable ending in "-" carries on in the next one.
 * A dotted tie (".-") joins two notes in some verses only: in the melody the second is `optional` (see melodyOf).
 */
export function parseScore(abc) {
  const lines = abc.split(/\r?\n/);
  const shift = keyShift(lines.find((l) => l.startsWith("K:"))?.match(/^K:\s*([A-G]b?)/)?.[1]);
  const raw = {};
  const bars = {};
  const words = [];
  let start = 0;
  let verse = 0;
  for (const line of lines) {
    const voice = line.match(/^\[V: (S\dV\d)\](.*)$/);
    if (voice) {
      const list = (raw[voice[1]] ??= []);
      if (voice[1] === "S1V1") [start, verse] = [list.length, 0];
      list.push(...notesIn(voice[2], shift, (bars[voice[1]] ??= new Map())));
    } else if (line.startsWith("w:")) words.push({ verse: ++verse, start, text: line.slice(2) });
  }

  const beatsOf = Object.fromEntries(
    Object.entries(raw).map(([id, notes]) => {
      let beat = 0;
      for (const n of notes) [n.beat, beat] = [beat, beat + n.beats];
      return [id, beat];
    }),
  );
  const beats = beatsOf.S1V1;
  if (!beats || Object.values(beatsOf).some((b) => Math.abs(b - beats) > 1e-9))
    throw new Error(`The voices have different lengths: ${JSON.stringify(beatsOf)}`);

  const syllables = [];
  for (const line of words) {
    const parts = line.text.replace(/^\s*\d+\.~/, "").replace(/-/g, "- ").split(/\s+/).filter(Boolean);
    parts.forEach((text, i) => {
      const note = raw.S1V1[line.start + i];
      if (!note) throw new Error(`Verse ${line.verse} has more syllables than notes`);
      if (text !== "*") syllables.push({ verse: line.verse, text, beat: note.beat });
    });
  }

  const voices = Object.fromEntries(
    Object.entries(raw).map(([id, notes]) => {
      const joined = [];
      let tied;
      for (const { pitch, beat, beats: length, tie } of notes) {
        const last = joined.at(-1);
        const optional = tied === ".-" && id === "S1V1";
        if (tied && !optional && last.pitch === pitch) last.beats += length;
        else joined.push({ pitch, beat, beats: length, ...(optional ? { optional } : {}) });
        tied = tie;
      }
      return [id, joined];
    }),
  );
  return { voices, beats, syllables };
}

/** The melody as one verse sings it: an optional note without a syllable of its own is held, not struck again. */
export function melodyOf({ voices, syllables }, verse) {
  const sung = new Set(syllables.filter((s) => s.verse === verse.cuesFrom).map((s) => s.beat));
  const melody = [];
  for (const { optional, ...note } of voices.S1V1) {
    if (optional && !sung.has(note.beat)) melody.at(-1).beats += note.beats;
    else melody.push({ ...note });
  }
  return melody;
}

const plainWord = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The slides of a verse, each as its words. A blank line starts a new slide, as in the app. */
export const pagesOf = (verse) => verse.lyrics.split(/\n\s*\n/).map((page) => page.split(/\s+/).filter(Boolean));

/** Syllables as sung words: { text, beat }. A syllable ending in "-" carries on in the next one. */
function joinSyllables(syllables) {
  const sung = [];
  let open = false;
  for (const s of syllables) {
    if (open) sung.at(-1).text += s.text;
    else sung.push({ text: s.text, beat: s.beat });
    open = s.text.endsWith("-");
  }
  return sung;
}

/**
 * The beat on which every word of a verse is sung: [{ page, word, beat }], `word` counted on its page.
 * Every word must match the syllables under the notes. A verse the score only prints below the music
 * ("ownWords") gives its own syllables in "sung" ("thou-sand"); they take the notes of the verse it
 * names in "cuesFrom", one by one.
 */
export function wordBeats(syllables, verse, verses) {
  let own = syllables.filter((s) => s.verse === verse.cuesFrom);
  if (verse.ownWords) {
    if (!verses.some((v) => !v.ownWords && v.cuesFrom === verse.cuesFrom)) throw new Error(`${verse.label}: no verse to take the notes from`);
    if (!verse.sung) throw new Error(`${verse.label}: "sung" is missing (the words with a hyphen between syllables)`);
    const texts = verse.sung.replace(/-/g, "- ").split(/\s+/).filter(Boolean);
    if (texts.length !== own.length) throw new Error(`${verse.label}: ${texts.length} syllables for ${own.length} notes`);
    own = own.map(({ beat }, i) => ({ text: texts[i], beat }));
  }
  const sung = joinSyllables(own);
  const words = pagesOf(verse).flatMap((page, p) => page.map((text, word) => ({ page: p, word, text })));
  const timed = words.map(({ page, word, text }, i) => {
    if (plainWord(text) !== plainWord(sung[i]?.text ?? "")) throw new Error(`${verse.label}: "${text}" is not under the notes (found "${sung[i]?.text ?? "nothing"}")`);
    return { page, word, beat: sung[i].beat };
  });
  if (sung.length !== words.length) throw new Error(`${verse.label}: the score has more words than the lyrics`);
  return timed;
}

/** The beat on which each slide of a verse is first sung. */
export const pageBeats = (syllables, verse, verses) =>
  wordBeats(syllables, verse, verses).filter((w) => w.word === 0).map((w) => w.beat);

/** Years after which nobody named in a work can still be protected, even someone very young then. */
const VERY_OLD = 165;
const PROTECTED = 70;

/**
 * Throws, saying why, unless everyone who made the hymn died more than 70 years ago or released
 * their work (the rule in CONTRIBUTING.md). `workFrom` is for people whose death year isn't known:
 * someone at work 165 years ago died more than 70 years ago (even at 15 then, and living to 110).
 */
export function checkRights(hymn, today) {
  const { source, people = [], checkedBy, checkedOn } = hymn.rights ?? {};
  if (!source || people.length === 0) throw new Error(`${hymn.title}: no rights record`);
  if (!checkedBy || !checkedOn) throw new Error(`${hymn.title}: the rights record doesn't say who checked it, and when`);
  const year = today.getFullYear();
  for (const { name, role, died, workFrom, release } of people) {
    if (release || year - died > PROTECTED || year - workFrom >= VERY_OLD) continue;
    throw new Error(`${hymn.title}: ${name ?? "someone"} (${role}) may still be protected. Needs a death year more than ${PROTECTED} years ago, or a release.`);
  }
}
