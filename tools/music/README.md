# Music packages

This tool makes the hymns with music: a file (`.wfpack`) with the words and soft piano and strings, which a church opens in WorshipFree. It reads a printed-hymnal score, plays it with recordings of real instruments, and works out when each slide should appear, and when each word is sung, from the syllables under the notes.

The recordings (about 116 MB) and the finished packages are never committed. Git ignores `samples/` and `out/` here.

## Before you start

You need Node, the project's own packages (`npm install`), and `ffmpeg` on your path.

Put the recordings in `tools/music/samples/`:

| Folder | Files | From | Licence |
|---|---|---|---|
| `piano/` | `Samples/*v5.flac`, the notes A, C, D# and F# from A1 to A5 | [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano) by Alexander Holm | CC BY 3.0 |
| `strings/` | The sustained vibrato (`susvib`, `susVib`) recordings, first loudness (`v1`), of the violin, viola and cello sections | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios | CC0 |

Keep the file names: the note is read from them, and the tool stops if a recording doesn't sound like its name.

## Making a package

```
node tools/music/build.mjs --samples tools/music/samples --out tools/music/out/amazing-grace.wfpack amazing-grace
```

Name several hymns to put them in one package, and add `--title "…"` to name it.

It stops with an error when:

- the four voices have different lengths, or the score has something the tool can't read;
- the words of a slide aren't the ones under the notes, or `sung` doesn't have a syllable for every note;
- the music is too loud at its loudest point, or its loudness is out of range;
- the rights record is missing or doesn't pass.

Always listen to the whole hymn before sharing it. The tool can't tell whether it sounds good.

## Adding a hymn

1. Put the score in `scores/`, in the ABC format of the [Open Hymnal Project](http://openhymnal.org/), with four voices.
2. Copy `hymns/amazing-grace.json` and change it:
   - `tempo`: beats a minute. `lead`: how many seconds before the singing the next slide inside a verse appears. The first slide of a verse appears three beats before it, with the count-in.
   - `closeFrom`: the beat where the last line starts. It is recorded twice, once leading into the next verse and once ending the hymn, so a church can leave out verses.
   - `finalChord`: the notes of the last chord (MIDI numbers).
   - `verses`: a blank line in `lyrics` starts a new slide. `cuesFrom` is the verse's number in the score. For a verse printed only below the music, add `"ownWords": true` and `sung`: its words with a hyphen between syllables ("thou-sand"). The syllables take the notes of the verse in `cuesFrom`, one by one, so there must be as many.
   - `style`: `piano`, `soft-strings` or `full`.
   - `rights`: see below.

   - `meter`: `3/4`, `4/4` or `6/8`, in a major key. A beat is always a quarter note, so a bar of 6/8 has three, and `tempo` counts quarter notes there too. For a hymn in 3/2, halve every note in the score and call it `3/4`. `pickup`: beats before the first barline (1 if left out). `phraseFrom`: the beat where a phrase starts, if it isn't 0 (it can be negative).
   - `hold`: beats to hold the last note of a verse, so people can breathe before the next one. The last note must be longer than the count-in: three beats, or four and a half in 6/8; the tool stops if it isn't.

Put a refrain under every verse in the score, and at the end of every verse's `lyrics`. In the score, `.-` between two notes of the melody means that only some verses sing the second one.

Check who made the harmony, not only the tune: it often has its own rights. If it isn't free, write a new one.

## The rights record

"Marked public domain" in a hymnal usually follows US law, which isn't enough. As [CONTRIBUTING.md](../../CONTRIBUTING.md) says, everyone who made the hymn must have died more than 70 years ago or have released their work. The record names:

- `source`: the edition the score comes from;
- `people`: every author, translator, composer and arranger, with `died` (year). If they released the work, add `release`, saying where. If nobody knows when they died, add `workFrom`, the year of the work: it passes only when that is 165 years ago or more;
- `checkedBy` and `checkedOn`: the person who checked it, and when.

## Credit

The piano's licence requires credit wherever the music is shared. The tool puts it in the song's details. Put it on the download page too:

> Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0, arranged and mixed.

The new harmonies (marked WorshipFree in `people`) and the finished recordings are free for anyone to use, copy and share, as the project owner decided on 2027-01-01. The piano credit stays with them.
