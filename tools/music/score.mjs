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

function notesIn(text, shift) {
  const plain = text.replace(/\[Q:[^\]]*\]/g, "").replace(/![^!]*!/g, "").replace(/[()|:\]]/g, " ");
  const notes = [];
  for (const token of plain.match(/\S+/g) ?? []) {
    // Notes may be written together, e.g. "B/G/". Anything else (accidentals, rests, chords) is refused.
    const parts = [...token.matchAll(/([A-Ga-g])([,']*)(\d*)(\/?)(\d*)(-?)/g)];
    if (parts.map((m) => m[0]).join("") !== token) throw new Error(`Can't read "${token}" in the score`);
    for (const [, letter, octaves, top, slash, bottom, tie] of parts) {
      const upper = letter.toUpperCase();
      let pitch = 60 + STEP[upper] + shift(upper) + (letter === upper ? 0 : 12);
      for (const o of octaves) pitch += o === "," ? -12 : 12;
      notes.push({ pitch, beats: Number(top || 1) / (slash ? Number(bottom || 2) : 1), tie: tie === "-" });
    }
  }
  return notes;
}

/**
 * { voices: { S1V1: [{ pitch, beat, beats }], … }, beats, syllables: [{ verse, text, beat }] }
 * Pitches are MIDI numbers. Tied notes are one note. A syllable ending in "-" carries on in the next one.
 */
export function parseScore(abc) {
  const lines = abc.split(/\r?\n/);
  const shift = keyShift(lines.find((l) => l.startsWith("K:"))?.match(/^K:\s*([A-G]b?)/)?.[1]);
  const raw = {};
  const words = [];
  let start = 0;
  let verse = 0;
  for (const line of lines) {
    const voice = line.match(/^\[V: (S\dV\d)\](.*)$/);
    if (voice) {
      const list = (raw[voice[1]] ??= []);
      if (voice[1] === "S1V1") [start, verse] = [list.length, 0];
      list.push(...notesIn(voice[2], shift));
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
      let tied = false;
      for (const { pitch, beat, beats: length, tie } of notes) {
        const last = joined.at(-1);
        if (tied && last.pitch === pitch) last.beats += length;
        else joined.push({ pitch, beat, beats: length });
        tied = tie;
      }
      return [id, joined];
    }),
  );
  return { voices, beats, syllables };
}

const plainWord = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The slides of a verse, each as its words. A blank line starts a new slide, as in the app. */
export const pagesOf = (verse) => verse.lyrics.split(/\n\s*\n/).map((page) => page.split(/\s+/).filter(Boolean));

/**
 * The beat on which each slide of a verse is first sung, from the syllables under the notes.
 * Every word must match, except in a verse the score only prints below the music ("ownWords"): that
 * one changes slide on the same beats as the verse it names in "cuesFrom".
 */
export function pageBeats(syllables, verse, verses) {
  const pages = pagesOf(verse);
  if (verse.ownWords) {
    const model = verses.find((v) => !v.ownWords && v.cuesFrom === verse.cuesFrom);
    if (!model || pagesOf(model).length !== pages.length) throw new Error(`${verse.label}: no verse to take the slide changes from`);
    return pageBeats(syllables, model, verses);
  }
  const sung = [];
  let open = false;
  for (const s of syllables.filter((x) => x.verse === verse.cuesFrom)) {
    if (open) sung.at(-1).text += s.text;
    else sung.push({ text: s.text, beat: s.beat });
    open = s.text.endsWith("-");
  }
  const words = pages.flat();
  words.forEach((word, i) => {
    if (plainWord(word) !== plainWord(sung[i]?.text ?? "")) throw new Error(`${verse.label}: "${word}" is not under the notes (found "${sung[i]?.text ?? "nothing"}")`);
  });
  if (sung.length !== words.length) throw new Error(`${verse.label}: the score has more words than the lyrics`);
  let at = 0;
  return pages.map((page) => {
    const { beat } = sung[at];
    at += page.length;
    return beat;
  });
}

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
