// Song words as a printable PDF (A4): title, credits, the order it is sung, then each part once.
// Lyrics are the church's own content and are printed exactly as typed.

import type { Song } from "../lib/types";
import { effectiveSequence, sectionName } from "../lib/songText";
import { t } from "../i18n/core";
import { exportFileName, saveFile } from "./exportPlaylist";
import { addBrandFooter, loadBrandIcon } from "./pdfFooter";

export interface PrintSong {
  song: Song;
  /** A playlist's own order for this song, if it has one. */
  arrangement?: string[];
}

const PAGE = { width: 595.28, height: 841.89, margin: 56 };
const INK: [number, number, number] = [28, 30, 29];
const SOFT: [number, number, number] = [110, 116, 113];
const ACCENT: [number, number, number] = [176, 122, 18];

/** Build the PDF: each song starts on a new page (long songs carry on to the next). */
export async function makeSongsPdf(songs: PrintSong[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const width = PAGE.width - PAGE.margin * 2;
  const bottom = PAGE.height - PAGE.margin;
  let y = PAGE.margin;

  const write = (lines: string[], size: number, style: "normal" | "bold" | "italic", color: [number, number, number], lineHeight = size * 1.35) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
    for (const line of lines) {
      if (y + lineHeight > bottom) {
        doc.addPage();
        y = PAGE.margin;
      }
      doc.text(line, PAGE.margin, y + size);
      y += lineHeight;
    }
  };
  const wrap = (text: string, size: number, style: "normal" | "bold" | "italic") => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    return doc.splitTextToSize(text, width) as string[];
  };

  songs.forEach(({ song, arrangement }, i) => {
    if (i > 0) doc.addPage();
    y = PAGE.margin;

    write(wrap(song.title || t("kind.song"), 22, "bold"), 22, "bold", INK);
    const credits = [song.author, song.copyright, song.ccliNumber ? `CCLI ${song.ccliNumber}` : ""].filter(Boolean).join("  ·  ");
    if (credits) write(wrap(credits, 10, "normal"), 10, "normal", SOFT);

    const byId = new Map(song.sections.map((s) => [s.id, s]));
    const label = (id: string) => {
      const s = byId.get(id);
      return s ? (s.label ?? sectionName(s.type)) : id;
    };
    const order = effectiveSequence(song, arrangement).filter((id) => byId.has(id));
    if (order.length > 1) write(wrap(`${t("print.order")}: ${order.map(label).join(" – ")}`, 10, "italic"), 10, "italic", SOFT);

    // Accent line under the heading.
    y += 6;
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(1.2);
    doc.line(PAGE.margin, y, PAGE.margin + 60, y);
    y += 16;

    // Each part once, in the order it is first sung (then any parts the order leaves out).
    const seen = new Set<string>();
    const parts = [...order, ...song.sections.map((s) => s.id)].filter((id) => !seen.has(id) && seen.add(id));
    for (const id of parts) {
      const section = byId.get(id)!;
      const lines = section.lyrics.replace(/\r/g, "").split("\n");
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (!lines.length) continue;
      // Keep a short part together on one page.
      const height = 22 + lines.length * 16;
      if (y + Math.min(height, 120) > bottom) {
        doc.addPage();
        y = PAGE.margin;
      }
      write([label(id).toUpperCase()], 9.5, "bold", ACCENT, 15);
      for (const line of lines) {
        if (!line.trim()) y += 7; // a blank line (a new slide) is a small gap on paper
        else write(wrap(line, 12, "normal"), 12, "normal", INK, 16);
      }
      y += 12;
    }
  });

  addBrandFooter(doc, await loadBrandIcon(), { fromBottom: 26 });
  return doc.output("blob");
}

/** Make the PDF and save it. Returns false if the person cancelled the Save dialog. */
export async function printSongs(songs: PrintSong[], name: string): Promise<boolean> {
  return saveFile(await makeSongsPdf(songs), exportFileName(name, "pdf"));
}
