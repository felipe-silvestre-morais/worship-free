// Makes a music package (.wfpack) for WorshipFree from one hymn or several. See README.md.
//
//   node tools/music/build.mjs --samples <folder> --out <file.wfpack> <hymn> [<hymn>…]

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { strToU8, zipSync } from "fflate";
import { arrange } from "./arrange.mjs";
import { decodeAudio, joinPieces, loadInstruments, louder, measure, renderPieces, toMp3 } from "./render.mjs";
import { checkRights, parseScore } from "./score.mjs";

const LOUDNESS = -18;
/** How far the finished hymn may be from LOUDNESS. */
const LOUDNESS_RANGE = 1.5;
/** Peaks must stay below this, so the hymn is made a little quieter than LOUDNESS if they would not. */
const MAX_PEAK = -1;
const PEAK_ROOM = 0.5;
const CREDITS = [
  "Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0 (creativecommons.org/licenses/by/3.0), arranged and mixed.",
  "Strings: VSCO 2 Community Edition by Versilian Studios, CC0.",
];

const here = (path) => new URL(path, import.meta.url);

function buildHymn(id, bank) {
  const hymn = JSON.parse(readFileSync(here(`hymns/${id}.json`), "utf8"));
  checkRights(hymn, new Date());
  const pieces = arrange(parseScore(readFileSync(here(`scores/${hymn.score}`), "utf8")), hymn);
  const audio = renderPieces(pieces, bank);
  const byName = new Map(pieces.map((p, i) => [p.name, { ...p, x: audio[i] }]));

  /** The whole hymn, sung up to and including a verse. */
  const upTo = (from, last) =>
    joinPieces([from.get("intro"), ...hymn.verses.slice(0, last + 1).flatMap((v, i) => [from.get(`${v.id} body`), from.get(`${v.id} ${i === last ? "final" : "close"}`)])]);

  // One change of volume for the whole hymn, so joins don't jump. Every verse can be the last one sung.
  // Measured on finished MP3s, because the encoder changes the volume a little too.
  const last = hymn.verses.length - 1;
  const encode = (gain) => {
    const files = new Map(pieces.map((p) => [p.name, toMp3(louder(byName.get(p.name).x, gain))]));
    const played = new Map(pieces.map((p) => [p.name, { ...p, x: decodeAudio(files.get(p.name)) }]));
    return { files, levels: hymn.verses.map((_, i) => measure(upTo(played, i))) };
  };
  const firstGain = LOUDNESS - measure(upTo(byName, last)).loudness;
  const first = encode(firstGain).levels;
  const room = MAX_PEAK - PEAK_ROOM - Math.max(...first.map((l) => l.peak));
  const { files, levels } = encode(firstGain + Math.min(LOUDNESS - first[last].loudness, room));
  hymn.verses.forEach((verse, i) => {
    const { loudness, peak } = levels[i];
    console.log(`${hymn.title}, ending with ${verse.label}: ${loudness} LUFS, peak ${peak} dB`);
    if (peak >= MAX_PEAK) throw new Error(`Too loud at its loudest point (${peak} dB; it must be below ${MAX_PEAK} dB)`);
    if (i === last && Math.abs(loudness - LOUDNESS) > LOUDNESS_RANGE) throw new Error(`Loudness ${loudness} LUFS is too far from ${LOUDNESS}`);
  });

  const media = new Map();
  const pieceOf = (name) => {
    const { length, cues, words, count } = byName.get(name);
    const data = files.get(name);
    // The same id the app gives a file: the start of a hash of its content.
    const mediaId = createHash("sha256").update(data).digest("hex").slice(0, 32);
    media.set(mediaId, { id: mediaId, name: `${id} ${name}.mp3`, type: "audio/mpeg", data });
    return { mediaId, length, cues, words, count };
  };
  const song = {
    id: `music-${id}`,
    title: hymn.title,
    author: hymn.author,
    licenseStatus: "public-domain",
    language: hymn.language,
    tags: hymn.tags,
    updatedAt: new Date().toISOString(),
    sections: hymn.verses.map((v) => ({ id: v.id, type: "verse", label: v.label, lyrics: v.lyrics })),
    arrangement: hymn.verses.map((v) => v.id),
    music: {
      version: 1,
      intro: pieceOf("intro"),
      sections: Object.fromEntries(hymn.verses.map((v) => [v.id, Object.fromEntries(["body", "close", "final"].map((part) => [part, pieceOf(`${v.id} ${part}`)]))])),
      credits: [`Score: ${hymn.rights.source}.`, ...CREDITS].join("\n"),
    },
  };
  return { song, media: [...media.values()] };
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { samples: { type: "string" }, out: { type: "string" }, title: { type: "string" } } });
if (!values.samples || !values.out || positionals.length === 0) {
  console.error("Use: node tools/music/build.mjs --samples <folder> --out <file.wfpack> [--title <name>] <hymn> [<hymn>…]");
  process.exit(1);
}

const bank = loadInstruments(values.samples);
const built = positionals.map((id) => buildHymn(id, bank));
const songs = built.map((b) => b.song);
const media = built.flatMap((b) => b.media);

// The layout src/lib/pack.ts reads. Version 2 is the first with music.
const json = (value) => strToU8(JSON.stringify(value));
const zip = zipSync({
  "manifest.json": json({
    format: "worshipfree-pack",
    formatVersion: 2,
    title: values.title ?? (songs.length === 1 ? songs[0].title : "Hymns with music"),
    createdAt: new Date().toISOString(),
    everything: false,
    songPackage: true,
    counts: { songs: songs.length, playlists: 0, themes: 0, slides: 0, templates: 0, media: media.length },
  }),
  "songs.json": json(songs),
  "playlists.json": json([]),
  "themes.json": json([]),
  "library.json": json({ slideLibrary: [], templates: [], songLists: [], songUsage: [] }),
  "media.json": json(media.map((m) => ({ id: m.id, name: m.name, type: m.type, file: `media/${m.id}.mp3` }))),
  ...Object.fromEntries(media.map((m) => [`media/${m.id}.mp3`, [m.data, { level: 0 }]])),
});
const out = resolve(values.out);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, zip);
console.log(`${out}: ${songs.length} song(s), ${media.length} audio files, ${(zip.length / 1024 / 1024).toFixed(1)} MB`);
