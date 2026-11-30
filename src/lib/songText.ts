// Plain-text song format, shared by the song editor and the bundled hymn files.
//
//   [Verse 1]
//   Amazing grace! how sweet the sound,
//   That saved a wretch like me!
//
//   [Chorus]
//   ...
//
// A header in square brackets starts a section. A blank line inside a section starts a new slide.
// See PRODUCT_PLAN.md §5.

import { everyTranslation, getLanguage, t, tk, type MessageKey } from "../i18n/core";
import type { Section, SectionType, Song } from "./types";

export const SECTION_TYPES: SectionType[] = [
  "verse",
  "chorus",
  "pre-chorus",
  "bridge",
  "refrain",
  "intro",
  "interlude",
  "outro",
  "tag",
  "other",
];

/** Short code used in section ids and sequences: V1, C, PC, B… */
export const SECTION_CODES: Record<SectionType, string> = {
  verse: "V",
  chorus: "C",
  "pre-chorus": "PC",
  bridge: "B",
  refrain: "R",
  intro: "I",
  interlude: "IL",
  outro: "E",
  tag: "T",
  other: "O",
};

const SECTION_KEYS: Record<SectionType, MessageKey> = {
  verse: "section.verse",
  chorus: "section.chorus",
  "pre-chorus": "section.preChorus",
  bridge: "section.bridge",
  refrain: "section.refrain",
  intro: "section.intro",
  interlude: "section.interlude",
  outro: "section.outro",
  tag: "section.tag",
  other: "section.other",
};

/** "Verse", "Chorus"…: a part of a song, named in the app's language. */
export const sectionName = (type: SectionType): string => tk(SECTION_KEYS[type]);

const ALIASES: Record<string, SectionType> = {
  verse: "verse",
  v: "verse",
  chorus: "chorus",
  c: "chorus",
  "pre-chorus": "pre-chorus",
  "pre chorus": "pre-chorus",
  prechorus: "pre-chorus",
  pc: "pre-chorus",
  bridge: "bridge",
  b: "bridge",
  refrain: "refrain",
  r: "refrain",
  intro: "intro",
  i: "intro",
  interlude: "interlude",
  il: "interlude",
  outro: "outro",
  ending: "outro",
  end: "outro",
  e: "outro",
  tag: "tag",
  t: "tag",
  other: "other",
  o: "other",
};

let allAliases: { lang: string; names: Record<string, SectionType> } | undefined;
/**
 * Heading names in every language the app speaks, so "[Strophe 2]" or "[副歌]" work whatever the
 * app is set to. When two languages use the same word, the app's own language wins, then English
 * (and its short codes): in German "Refrain" is the chorus, in English it is a refrain.
 */
function aliases(): Record<string, SectionType> {
  const lang = getLanguage();
  if (allAliases?.lang !== lang) {
    const names: Record<string, SectionType> = {};
    for (const type of SECTION_TYPES)
      for (const name of everyTranslation(SECTION_KEYS[type]).reverse()) names[name.toLowerCase()] = type;
    Object.assign(names, ALIASES);
    for (const type of SECTION_TYPES) {
      const own = tk(SECTION_KEYS[type]);
      if (own) names[own.toLowerCase()] = type;
    }
    allAliases = { lang, names };
  }
  return allAliases.names;
}

export const HEADER_LINE = /^\s*\[([^\]]+)\]\s*$/;

/** "Verse 2" → { type: "verse", number: 2 }. Returns null for names that aren't a known type. */
export function parseSectionName(name: string): { type: SectionType; number?: number } | null {
  const match = name.trim().toLowerCase().match(/^(.*?)[\s-]*(\d+)?$/);
  if (!match) return null;
  const type = aliases()[match[1].trim()];
  if (!type) return null;
  return match[2] ? { type, number: Number(match[2]) } : { type };
}

/**
 * The heading to insert for a new section of `type`, given the text above the cursor.
 * Verses are always numbered: the one after the last verse above, starting at 1.
 * Other parts are unnumbered the first time, then numbered: [Chorus], [Chorus 2], [Chorus 3]…
 * An unnumbered heading counts as the previous number + 1 (so [Chorus] counts as 1).
 */
export function nextSectionHeader(textAbove: string, type: SectionType): string {
  let previous = 0;
  for (const line of textAbove.split(/\r?\n/)) {
    const header = line.match(HEADER_LINE);
    const parsed = header ? parseSectionName(header[1]) : null;
    if (parsed?.type === type) previous = parsed.number ?? previous + 1;
  }
  const next = previous + 1;
  const showNumber = type === "verse" || next > 1;
  return `[${sectionName(type)}${showNumber ? ` ${next}` : ""}]`;
}

export interface ParseResult {
  sections: Section[];
  warnings: string[];
}

/** Parse the plain-text format into sections. Never throws; problems come back as warnings. */
export function parseSongText(text: string): ParseResult {
  interface Draft {
    type: SectionType;
    number?: number;
    customLabel?: string;
    lines: string[];
  }

  const drafts: Draft[] = [];
  let current: Draft | undefined;
  const preamble: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, "");
    const header = line.match(HEADER_LINE);
    if (header) {
      const parsed = parseSectionName(header[1]);
      current = parsed
        ? { ...parsed, lines: [] }
        : { type: "other", customLabel: header[1].trim(), lines: [] };
      drafts.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  }

  // Text before the first header becomes a verse.
  if (preamble.some((l) => l.trim() !== "")) drafts.unshift({ type: "verse", lines: preamble });

  // Number unnumbered verses in order; number a repeated chorus/bridge/etc. from 2.
  // (When some verses are numbered explicitly, unnumbered ones continue after the highest number.)
  let nextVerse = Math.max(0, ...drafts.filter((d) => d.type === "verse").map((d) => d.number ?? 0)) + 1;
  const seenCount = new Map<SectionType, number>();
  for (const d of drafts) {
    const count = (seenCount.get(d.type) ?? 0) + 1;
    seenCount.set(d.type, count);
    if (d.number !== undefined) continue;
    if (d.type === "verse") d.number = nextVerse++;
    else if (count > 1) d.number = count;
  }

  const warnings: string[] = [];
  const usedIds = new Set<string>();
  const sections: Section[] = drafts.map((d) => {
    const label = d.customLabel ?? `${sectionName(d.type)}${d.number !== undefined ? ` ${d.number}` : ""}`;
    let id = `${SECTION_CODES[d.type]}${d.number ?? ""}`;
    if (usedIds.has(id)) {
      warnings.push(t("song.warnTwice", { label }));
      let n = 2;
      while (usedIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    usedIds.add(id);

    const lyrics = trimBlankLines(d.lines).join("\n");
    if (lyrics === "") warnings.push(t("song.warnEmpty", { label }));

    return { id, type: d.type, label, lyrics };
  });

  return { sections, warnings };
}

function trimBlankLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  // Collapse runs of blank lines into one (one blank line = one slide break).
  return lines.slice(start, end).filter((line, i, all) => line.trim() !== "" || all[i - 1]?.trim() !== "");
}

/** Turn sections back into the plain-text format. */
export function serializeSongText(sections: Section[]): string {
  return sections.map((s) => `[${s.label ?? sectionName(s.type)}]\n${s.lyrics}`).join("\n\n");
}

/** "V1 C V2 C" → section ids. Accepts ids, full names ("Verse 1") and custom labels, any case. */
export function parseSequence(input: string, sections: Section[]): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  const byId = new Map(sections.map((s) => [s.id.toLowerCase(), s.id]));
  const byLabel = new Map(sections.map((s) => [(s.label ?? "").toLowerCase().replace(/\s+/g, ""), s.id]));

  for (const token of input.split(/[\s,]+/).filter(Boolean)) {
    const lower = token.toLowerCase();
    let id = byId.get(lower) ?? byLabel.get(lower);
    if (!id) {
      const parsed = parseSectionName(token);
      if (parsed) id = byId.get(`${SECTION_CODES[parsed.type]}${parsed.number ?? ""}`.toLowerCase());
    }
    if (id) ids.push(id);
    else unknown.push(token);
  }
  return { ids, unknown };
}

/**
 * The order used when a song has no explicit sequence:
 * intro, then each verse followed by the pre-chorus and chorus (or refrain),
 * bridge + chorus after the last verse, any leftover sections, then ending and tag.
 */
export function defaultSequence(sections: Section[]): string[] {
  const ofType = (...types: SectionType[]) => sections.filter((s) => types.includes(s.type));
  const verses = ofType("verse");
  const chorus = ofType("chorus", "refrain")[0];
  const preChorus = ofType("pre-chorus")[0];

  if (!chorus || verses.length === 0) return sections.map((s) => s.id);

  const order: Section[] = [...ofType("intro")];
  for (const verse of verses) {
    order.push(verse);
    if (preChorus) order.push(preChorus);
    order.push(chorus);
  }
  const bridges = ofType("bridge");
  if (bridges.length > 0) order.push(...bridges, chorus);

  const endings = ofType("outro", "tag");
  const used = new Set([...order, ...endings]);
  order.push(...sections.filter((s) => !used.has(s)), ...endings);

  return order.map((s) => s.id);
}

/** The sequence that will actually be sung. */
export function effectiveSequence(song: Song, override?: string[]): string[] {
  if (override && override.length > 0) return override;
  if (song.arrangement.length > 0) return song.arrangement;
  return defaultSequence(song.sections);
}
