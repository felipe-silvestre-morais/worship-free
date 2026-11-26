import { formatDate, t } from "../i18n/core";
import type { ItemData, Playlist, PlaylistItem, ServiceTemplate } from "./types";

const newId = () => crypto.randomUUID();

/** The usual Sunday order, offered to every church to start from (and change). */
export function defaultTemplate(): ServiceTemplate {
  return {
    id: "default-sunday",
    name: t("playlist.firstName"),
    items: [
      {
        kind: "countdown",
        title: t("template.startsSoon"),
        countdown: { mode: "duration", seconds: 300, until: "10:30", advance: true },
      },
      { kind: "placeholder", label: t("template.callToWorship"), accepts: "scripture" },
      { kind: "section", title: t("template.worship") },
      { kind: "placeholder", label: t("template.song"), accepts: "song" },
      { kind: "placeholder", label: t("template.song"), accepts: "song" },
      { kind: "placeholder", label: t("template.song"), accepts: "song" },
      { kind: "section", title: t("template.sermon") },
      { kind: "placeholder", label: t("template.sermonReading"), accepts: "scripture" },
      { kind: "section", title: t("template.offering") },
      { kind: "placeholder", label: t("template.offeringSlide"), accepts: "slide" },
      { kind: "section", title: t("template.closing") },
      { kind: "placeholder", label: t("template.closingSong"), accepts: "song" },
    ],
  };
}

/** Strip the id so an item can be stored in a template or the slide library. */
export function toData(item: PlaylistItem): ItemData {
  const { id: _id, ...rest } = item;
  return rest as ItemData;
}

/** Give template items fresh ids for a new playlist. */
export function fromTemplate(template: ServiceTemplate, name: string): Playlist {
  return {
    id: newId(),
    name,
    items: template.items.map((item) => ({ ...structuredClone(item), id: newId() }) as PlaylistItem),
  };
}

/**
 * Turn a playlist into a template. With `asSlots`, songs and readings become empty slots
 * (so next week starts with the same order but new songs); other slides are kept as they are.
 */
export function templateFromPlaylist(playlist: Playlist, name: string, asSlots: boolean): ServiceTemplate {
  const items = playlist.items.map((item): ItemData => {
    if (asSlots && item.kind === "song") return { kind: "placeholder", label: t("template.song"), accepts: "song" };
    if (asSlots && item.kind === "scripture") return { kind: "placeholder", label: t("template.reading"), accepts: "scripture" };
    return structuredClone(toData(item));
  });
  return { id: newId(), name: undatedName(name), items };
}

/** Short date in the user's language, e.g. "30 Nov" or "Nov 30". */
export function shortDate(date: Date): string {
  return formatDate(date, { day: "numeric", month: "short" });
}

/** Name for a playlist started from a template: "Sunday service, 30 Nov". */
export function datedName(templateName: string, date = new Date()): string {
  return `${templateName || t("template.service")}, ${shortDate(date)}`;
}

/** Undo datedName, so saving "Sunday service, 30 Nov" as a template doesn't keep the date. */
export function undatedName(name: string): string {
  const comma = name.lastIndexOf(", ");
  if (comma <= 0) return name;
  const tail = name.slice(comma + 2);
  // Any day of a leap year, in the same format datedName uses.
  for (let d = new Date(2024, 0, 1); d.getFullYear() === 2024; d.setDate(d.getDate() + 1)) {
    if (shortDate(d) === tail) return name.slice(0, comma);
  }
  return name;
}

/** First empty slot in a playlist that takes this kind of thing. */
export function firstSlot(items: PlaylistItem[], accepts: "song" | "scripture" | "slide"): PlaylistItem | undefined {
  return items.find((i) => i.kind === "placeholder" && i.accepts === accepts);
}
