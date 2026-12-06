import { formatNumber, t } from "../i18n/core";
import type { PlaylistItem, Song } from "../lib/types";

/** Short name for a playlist item, as shown in the service order and on the stage. */
export function describe(item: PlaylistItem, song: Song | undefined): string {
  const chosen = item.kind === "song" ? undefined : item.orderName?.trim();
  if (chosen) return chosen;
  return automaticName(item, song);
}

/** The name made from an item's contents, used when no name was chosen for it. */
export function automaticName(item: PlaylistItem, song: Song | undefined): string {
  switch (item.kind) {
    case "song":
      return song?.title ?? t("playlist.deletedSong");
    case "text":
      return item.title || item.body.split("\n")[0] || t("kind.text");
    case "scripture":
      return [item.reference || t("kind.scripture"), item.version].filter(Boolean).join(" ");
    case "image":
      return item.caption || item.name || t("kind.image");
    case "video":
      return item.name || t("kind.video");
    case "countdown": {
      const unit = (n: number, u: "second" | "minute") => formatNumber(n, { style: "unit", unit: u, unitDisplay: "short" });
      const length =
        item.countdown.mode === "duration"
          ? item.countdown.seconds < 60
            ? unit(item.countdown.seconds, "second")
            : unit(Math.round(item.countdown.seconds / 60), "minute")
          : t("playlist.until", { time: item.countdown.until });
      return `${item.title || t("kind.countdown")}, ${length}`;
    }
    case "announcements":
      return `${item.heading || t("kind.announcements")}, ${t("count.notice", { count: item.entries.length })}`;
    case "servicestart":
      return `${item.title || t("kind.servicestart")}, ${t("count.group", { count: item.groups.length })}`;
    case "spotlight":
      return `${item.title || t("kind.spotlight")}, ${t("count.block", { count: item.blocks.length })}`;
    case "offering":
      return item.title || t("kind.offering");
    case "contact":
      return item.title || t("kind.contact");
    case "communion":
      return item.title || t("kind.communion");
    case "baptism":
      return item.title || t("kind.baptism");
    case "blank":
      return t("playlist.blankSlide");
    case "section":
      return item.title || t("kind.section");
    case "placeholder":
      return item.label || t("kind.placeholder");
  }
}
