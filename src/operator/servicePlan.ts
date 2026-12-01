// The service plan: the order of the service as a printable PDF (A4), for the people running it.
// Sections are headings; every slide is a numbered line, songs with the order they are sung.

import { t } from "../i18n/core";
import { effectiveSequence } from "../lib/songText";
import type { PlaylistItem, Song } from "../lib/types";
import { describe } from "./describeItem";
import { exportFileName, saveFile } from "./exportPlaylist";
import { addBrandFooter, loadBrandIcon } from "./pdfFooter";

export type PlanRow =
  | { type: "section"; title: string }
  | { type: "item"; /** Position among the numbered slides, or undefined for an empty slot. */ n?: number; kind: PlaylistItem["kind"]; title: string; detail: string };

/** What goes on the plan, in order. Numbers match the ones in the service order on screen. */
export function planRows(items: PlaylistItem[], songs: Song[]): PlanRow[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const rows: PlanRow[] = [];
  let n = 0;
  for (const item of items) {
    if (item.kind === "section") {
      rows.push({ type: "section", title: item.title.trim() });
      continue;
    }
    const song = item.kind === "song" ? byId.get(item.songId) : undefined;
    const detail: string[] = [];
    if (song) {
      if (song.author) detail.push(song.author);
      const order = effectiveSequence(song, item.kind === "song" ? item.arrangement : undefined);
      if (order.length > 0) detail.push(order.join(" "));
    }
    if (item.hidden) detail.push(t("playlist.hiddenNote"));
    rows.push({ type: "item", n: item.kind === "placeholder" ? undefined : ++n, kind: item.kind, title: describe(item, song), detail: detail.join("  ·  ") });
  }
  return rows;
}

const PAGE = { width: 595.28, height: 841.89, margin: 56 };
const INK: [number, number, number] = [28, 30, 29];
const SOFT: [number, number, number] = [110, 116, 113];
const ACCENT: [number, number, number] = [176, 122, 18];

export interface PlanInput {
  name: string;
  churchName?: string;
  items: PlaylistItem[];
  songs: Song[];
  /** A kind's name in the app's language ("Scripture", "Countdown"…). */
  kindName: (kind: PlaylistItem["kind"]) => string;
}

/** Build the PDF. A long service carries on to more pages. */
export async function makeServicePlanPdf({ name, churchName, items, songs, kindName }: PlanInput): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const left = PAGE.margin;
  const right = PAGE.width - PAGE.margin;
  const bottom = PAGE.height - PAGE.margin - 18; // room for the WorshipFree mark
  let y = PAGE.margin;

  const font = (size: number, style: "normal" | "bold" | "italic", color: [number, number, number]) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const wrap = (text: string, width: number, size: number, style: "normal" | "bold" | "italic") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    return doc.splitTextToSize(text, width) as string[];
  };
  const room = (height: number) => {
    if (y + height > bottom) {
      doc.addPage();
      y = PAGE.margin;
    }
  };

  // Heading
  font(24, "bold", INK);
  const heading = wrap(name.trim() || t("template.service"), right - left, 24, "bold");
  for (const line of heading) {
    doc.text(line, left, y + 24);
    y += 30;
  }
  if (churchName?.trim()) {
    font(11, "normal", SOFT);
    doc.text(churchName.trim(), left, y + 11);
    y += 18;
  }
  y += 4;
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(1.2);
  doc.line(left, y, left + 60, y);
  y += 22;

  const numberWidth = 26;
  const kindWidth = 96;
  const textLeft = left + numberWidth + 8;
  const textWidth = right - kindWidth - textLeft;

  for (const row of planRows(items, songs)) {
    if (row.type === "section") {
      // A heading for the part of the service, with some air above it (but not at the top of a page).
      room(60);
      if (y > PAGE.margin) y += 10;
      // A section with no name is only a gap.
      if (!row.title) continue;
      font(13, "bold", ACCENT);
      const lines = wrap(row.title.toUpperCase(), right - left, 13, "bold");
      for (const line of lines) {
        doc.text(line, left, y + 13);
        y += 17;
      }
      doc.setDrawColor(220, 218, 210);
      doc.setLineWidth(0.6);
      doc.line(left, y, right, y);
      y += 9;
      continue;
    }

    const title = wrap(row.title, textWidth, 12.5, row.kind === "song" ? "bold" : "normal");
    const detail = row.detail ? wrap(row.detail, textWidth, 9.5, "normal") : [];
    const height = title.length * 16 + detail.length * 13 + 8;
    room(height);

    if (row.n !== undefined) {
      font(12.5, "normal", SOFT);
      doc.text(String(row.n), left + numberWidth, y + 12.5, { align: "right" });
    }
    font(12.5, row.kind === "song" ? "bold" : "normal", row.kind === "placeholder" ? SOFT : INK);
    title.forEach((line, i) => doc.text(line, textLeft, y + 12.5 + i * 16));
    font(9, "normal", SOFT);
    doc.text(kindName(row.kind).toUpperCase(), right, y + 12, { align: "right" });
    if (detail.length > 0) {
      font(9.5, "normal", SOFT);
      detail.forEach((line, i) => doc.text(line, textLeft, y + title.length * 16 + 9 + i * 13));
    }
    y += height;
  }

  addBrandFooter(doc, await loadBrandIcon(), { fromBottom: 26 });
  return doc.output("blob");
}

/** Make the plan and save it. Returns false if the person cancelled the Save dialog. */
export async function saveServicePlan(input: PlanInput, fileName: string): Promise<boolean> {
  return saveFile(await makeServicePlanPdf(input), exportFileName(fileName, "pdf"));
}
