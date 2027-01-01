import { t } from "../i18n/core";
import { canvasText } from "./canvas";
import { splitPages } from "./richText";
import { effectiveSequence } from "./songText";
import { DEFAULT_TEXT_LAYOUT, type Playlist, type PlaylistItem, type ResolvedSlide, type Section, type Song } from "./types";

/** Announcement cards on one slide when they are shown together. */
export const ANNOUNCEMENTS_PER_SLIDE = 4;
export const MAX_ANNOUNCEMENTS_PER_SLIDE = 12;

/** Columns of announcement cards: `columns` if chosen, otherwise what suits `n` cards on a wide screen. */
export function announcementColumns(n: number, columns?: number): number {
  if (columns && columns > 0) return Math.min(columns, Math.max(n, 1));
  if (n <= 3) return Math.max(n, 1);
  if (n === 4) return 2;
  if (n <= 6 || n === 9) return 3;
  return 4;
}

/** Roughly how much scripture fits on one slide and stays readable from the back. */
export const SCRIPTURE_MAX_CHARS = 420;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function firstWords(text: string): string {
  const line = text.split(/\r?\n/).find((l) => l.trim() !== "" && !/^\s*-{3,}\s*$/.test(l)) ?? "";
  return line.replace(/^[#\-*•\s]+/, "").replace(/[*_]/g, "").trim().slice(0, 40);
}

/**
 * Scripture slides: a blank line always starts a new slide, and a long passage is split
 * between lines or sentences so no slide holds much more than SCRIPTURE_MAX_CHARS.
 */
export function splitScripture(text: string, maxChars = SCRIPTURE_MAX_CHARS): string[] {
  const pages: string[] = [];
  for (const block of text.split(/\r?\n\s*\r?\n/)) {
    // Pieces: each line, and each sentence of a line that is too long on its own.
    // `newLine` keeps the line breaks the reader typed; sentences of one line rejoin with a space.
    const pieces = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .flatMap((line) =>
        (line.length > maxChars ? line.split(/(?<=[.;:!?])\s+/) : [line]).map((text, i) => ({ text, newLine: i === 0 })),
      );
    let current = "";
    for (const piece of pieces) {
      if (current && current.length + piece.text.length + 1 > maxChars) {
        pages.push(current);
        current = "";
      }
      current += current === "" ? piece.text : (piece.newLine ? "\n" : " ") + piece.text;
    }
    if (current) pages.push(current);
  }
  return pages.length > 0 ? pages : [""];
}

export interface SplitOptions {
  /** Split a block into several slides when it has more than this many lines. */
  maxLines?: number;
}

/** Split lyrics into slides: a blank line starts a new slide. */
export function splitLyrics(lyrics: string, options: SplitOptions = {}): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const raw of lyrics.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "") {
      if (current.length > 0) blocks.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) blocks.push(current);

  const { maxLines } = options;
  if (!maxLines || maxLines < 1) return blocks;

  return blocks.flatMap((block) => {
    const chunks: string[][] = [];
    for (let i = 0; i < block.length; i += maxLines) chunks.push(block.slice(i, i + maxLines));
    return chunks;
  });
}

function defaultLabel(section: Section): string {
  if (section.label) return section.label;
  return section.type.charAt(0).toUpperCase() + section.type.slice(1);
}

export interface BuildSongOptions extends SplitOptions {
  /** Prefix used to make slide keys unique, usually the playlist item id. */
  keyPrefix: string;
  /** Overrides the song's own arrangement (list of section ids). */
  arrangement?: string[];
  /** The church's CCLI licence number, added to the credits. */
  ccliLicence?: string;
}

/** Turn a song into slides, following its arrangement. */
export function buildSongSlides(song: Song, options: BuildSongOptions): ResolvedSlide[] {
  const order = effectiveSequence(song, options.arrangement);
  const byId = new Map(song.sections.map((s) => [s.id, s]));
  const slides: ResolvedSlide[] = [];

  order.forEach((sectionId, position) => {
    const section = byId.get(sectionId);
    if (!section) return;

    const pages = splitLyrics(section.lyrics, { maxLines: options.maxLines });
    const base = defaultLabel(section);
    const music = song.music && Object.hasOwn(song.music.sections, sectionId) ? song.music.sections[sectionId] : undefined;
    const timed = new Set([...(music?.body.words ?? []), ...(music?.close.words ?? [])].map((w) => w.page));

    pages.forEach((lines, pageIndex) => {
      slides.push({
        key: `${options.keyPrefix}:${position}:${pageIndex}`,
        kind: "song",
        label: pages.length > 1 ? `${base} (${pageIndex + 1}/${pages.length})` : base,
        lines,
        ...(timed.has(pageIndex) ? { timed: true } : {}),
      });
    });
  });

  // Credits on the first slide, as CCLI licensing asks for.
  if (slides.length > 0) slides[0].footer = songCredits(song, options.ccliLicence);

  return slides;
}

/**
 * "Title — Author · © 1999 Publisher · CCLI Song #1234 · CCLI Licence #5678" (empty parts left out).
 * The church licence number is only added for songs that have a CCLI song number.
 */
export function songCredits(song: Song, ccliLicence?: string): string {
  const head = song.author ? `${song.title} — ${song.author}` : song.title;
  const parts = [head];
  if (song.copyright) parts.push(song.copyright.startsWith("©") ? song.copyright : `© ${song.copyright}`);
  if (song.ccliNumber) {
    parts.push(`CCLI Song #${song.ccliNumber}`);
    if (ccliLicence) parts.push(`CCLI Licence #${ccliLicence}`);
  }
  return parts.join(" · ");
}

export interface PlaylistSlides {
  slides: ResolvedSlide[];
  /** Index in `slides` where each item that produced slides begins. */
  itemStarts: number[];
}

export interface PlaylistOptions extends SplitOptions {
  /** The church's CCLI licence number, added to song credits. */
  ccliLicence?: string;
  /** Works out the theme for an item (see resolveThemeId in themes.ts). */
  themeIdFor?: (item: PlaylistItem, song: Song | undefined) => string;
}

/** Flatten a whole playlist into one list of slides, remembering where each item starts. */
export function buildPlaylistSlides(playlist: Playlist, songs: Song[], options: PlaylistOptions = {}): PlaylistSlides {
  const songById = new Map(songs.map((s) => [s.id, s]));
  const slides: ResolvedSlide[] = [];
  const itemStarts: number[] = [];

  for (const item of playlist.items) {
    if (item.hidden) continue;
    const song = item.kind === "song" ? songById.get(item.songId) : undefined;
    const itemSlides = buildItemSlides(item, song, options);
    const themeId = options.themeIdFor?.(item, song);
    if (themeId) for (const s of itemSlides) s.themeId = themeId;

    if (itemSlides.length > 0) itemStarts.push(slides.length);
    slides.push(...itemSlides);
  }

  return { slides, itemStarts };
}

function buildItemSlides(item: PlaylistItem, song: Song | undefined, options: PlaylistOptions): ResolvedSlide[] {
  const key = `${item.id}:0`;

  switch (item.kind) {
    case "song":
      if (!song) return [];
      return buildSongSlides(song, {
        maxLines: options.maxLines,
        keyPrefix: item.id,
        arrangement: item.arrangement,
        ccliLicence: options.ccliLicence,
      });

    case "text": {
      if (item.canvas)
        return [
          {
            key,
            kind: "text",
            label: item.title || firstWords(canvasText(item.canvas.elements)) || t("templates.slide"),
            lines: [],
            canvas: item.canvas.elements,
            canvasBackground: item.canvas.background,
          },
        ];
      const pages = splitPages(item.body);
      const layout = { ...DEFAULT_TEXT_LAYOUT, ...item.layout };
      const name = item.title || firstWords(item.body) || t("kind.text");
      return pages.map((body, i) => ({
        key: `${item.id}:${i}`,
        kind: "text",
        label: pages.length > 1 ? `${name} (${i + 1}/${pages.length})` : name,
        title: i === 0 ? item.title || undefined : undefined,
        lines: body.split("\n"),
        rich: { body, layout },
      }));
    }

    case "scripture": {
      const pages = splitScripture(item.text);
      const reference = item.version ? `${item.reference} (${item.version})` : item.reference;
      return pages.map((body, i) => ({
        key: `${item.id}:${i}`,
        kind: "scripture",
        label: pages.length > 1 ? `${item.reference || t("kind.scripture")} (${i + 1}/${pages.length})` : item.reference || t("kind.scripture"),
        lines: body.split("\n"),
        title: item.title?.trim() || undefined,
        rich: { body, layout: DEFAULT_TEXT_LAYOUT },
        picture: item.picture?.mediaId ? item.picture : undefined,
        footer: reference || undefined,
      }));
    }

    case "communion":
    case "baptism": {
      const reference = item.version ? `${item.reference} (${item.version})` : item.reference;
      const name = item.title || t(item.kind === "communion" ? "kind.communion" : "kind.baptism");
      // Like scripture: a long passage (or a blank line) goes on to another slide. No verse: just the heading.
      const pages = item.text.trim() ? splitScripture(item.text) : [""];
      return pages.map((body, i) => ({
        key: `${item.id}:${i}`,
        kind: item.kind,
        label: pages.length > 1 ? `${name} (${i + 1}/${pages.length})` : name,
        title: item.title.trim() || undefined,
        lines: body ? body.split("\n") : [],
        rich: { body, layout: DEFAULT_TEXT_LAYOUT },
        picture: item.picture?.mediaId ? item.picture : undefined,
        footer: body ? reference || undefined : undefined,
      }));
    }

    case "announcements": {
      const perSlide = Math.min(Math.max(Math.round(item.perSlide ?? ANNOUNCEMENTS_PER_SLIDE), 1), MAX_ANNOUNCEMENTS_PER_SLIDE);
      const groups = item.layout === "single" ? item.entries.map((e) => [e]) : chunk(item.entries, perSlide);
      const name = item.heading || t("kind.announcements");
      return groups.map((entries, i) => ({
        key: `${item.id}:${i}`,
        kind: "announcements",
        label: item.layout === "single" ? entries[0].title || name : groups.length > 1 ? `${name} (${i + 1}/${groups.length})` : name,
        title: item.heading || undefined,
        lines: [],
        announcements: {
          heading: item.heading || undefined,
          entries,
          accent: item.accent,
          single: item.layout === "single",
          columns: item.columns || undefined,
        },
      }));
    }

    case "spotlight": {
      const blocks = item.blocks.filter((b) => b.title.trim() || b.text.trim() || b.imageId);
      return [
        {
          key,
          kind: "spotlight",
          label: item.title || t("kind.spotlight"),
          title: item.title || undefined,
          lines: [],
          spotlight: { blocks, seconds: Math.max(3, item.seconds || 8), accent: item.accent, imageSide: item.imageSide ?? "right" },
        },
      ];
    }

    case "offering": {
      const { id: _id, kind: _kind, themeId: _theme, ...offering } = item;
      return [{ key, kind: "offering", label: item.title || t("kind.offering"), title: item.title || undefined, lines: [], offering, picture: offering.picture?.mediaId ? offering.picture : undefined }];
    }

    case "contact": {
      const { id: _id, kind: _kind, themeId: _theme, ...contact } = item;
      return [{ key, kind: "contact", label: item.title || t("slides.contactUs"), title: item.title || undefined, lines: [], contact }];
    }

    case "servicestart": {
      const groups = item.groups.filter((g) => g.name.trim() || g.entries.some((e) => e.title.trim()));
      const slide: ResolvedSlide = {
        key,
        kind: "servicestart",
        label: item.title || t("kind.servicestart"),
        title: item.title || undefined,
        lines: [],
        countdown: item.countdown,
        carousel: { groups, seconds: Math.max(3, item.seconds || 8), accent: item.accent },
      };
      const endText = item.countdown.endText?.trim();
      // No countdown: the end text is a slide of its own, shown when you press Next.
      if (item.countdown.mode === "manual" && endText)
        return [slide, { ...slide, key: `${key}:finale`, label: endText, finale: true }];
      return [slide];
    }

    case "image":
      return [
        {
          key,
          kind: "image",
          label: item.caption || item.name || t("kind.image"),
          lines: [],
          mediaRef: item.mediaId,
          fit: item.fit,
          footer: item.caption || undefined,
        },
      ];

    case "video":
      return [
        {
          key,
          kind: "video",
          label: item.name || t("kind.video"),
          lines: [],
          mediaRef: item.mediaId,
          fit: item.fit,
          loop: item.loop,
          muted: item.muted,
        },
      ];

    case "countdown":
      return [
        {
          key,
          kind: "countdown",
          label: item.title || t("kind.countdown"),
          title: item.title || undefined,
          lines: [],
          countdown: item.countdown,
        },
      ];

    case "blank":
      return [{ key, kind: "blank", label: t("kind.blank"), lines: [] }];

    // Headings and empty slots only organise the service order; nothing goes on the screen.
    case "section":
    case "placeholder":
      return [];
  }
}
