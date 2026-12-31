// Phone remote: what the operator tells the phone, and what the phone may ask for.
// The local server (src/remote/plugin.ts) only passes these along.

import type { ScreenMode } from "./presenter";
import type { ResolvedSlide } from "./types";

/**
 * Buttons on the phone. Anything else sent by a phone is ignored. The desktop app has its own copy
 * of this list (ACTIONS in src-tauri/src/remote.rs).
 */
export const REMOTE_ACTIONS = ["next", "prev", "nextItem", "prevItem", "black", "logo", "freeze", "music"] as const;
export type RemoteAction = (typeof REMOTE_ACTIONS)[number];

export type RemoteCommand = { action: RemoteAction } | { action: "goto"; index: number };

export interface RemoteSlide {
  label: string;
  /** First lines of text, to recognise the slide. */
  text: string;
}

export interface RemoteState {
  playlist: string;
  index: number;
  total: number;
  screen: ScreenMode;
  frozen: boolean;
  /** Only when the song on screen has music that can be played. */
  music?: { playing: boolean };
  current?: RemoteSlide & { item: string };
  next?: RemoteSlide & { item: string };
  /** The service order, to jump to any song or slide. */
  items: { title: string; start: number }[];
}

export function isRemoteCommand(value: unknown): value is RemoteCommand {
  if (!value || typeof value !== "object") return false;
  const v = value as { action?: unknown; index?: unknown };
  if (v.action === "goto") return Number.isInteger(v.index) && (v.index as number) >= 0 && (v.index as number) < 100_000;
  return typeof v.action === "string" && (REMOTE_ACTIONS as readonly string[]).includes(v.action);
}

/** A slide as the phone shows it: its caption and the start of its text. */
export function remoteSlide(slide: ResolvedSlide): RemoteSlide {
  const text =
    slide.lines.length > 0
      ? slide.lines.slice(0, 2).join(" / ")
      : slide.rich
        ? slide.rich.body.replace(/[#*>-]/g, "").split("\n").filter((l) => l.trim()).slice(0, 2).join(" / ")
        : slide.title ?? "";
  return { label: slide.label, text: text.length > 140 ? `${text.slice(0, 139)}…` : text };
}
