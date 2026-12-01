// Export a playlist as a PDF or a PowerPoint file (which Google Slides and Keynote open too).
// Each slide is drawn exactly as the projector shows it, then saved as a picture; the slide's
// words go in the speaker notes of the PowerPoint file.

import { addBrandFooter, loadBrandIcon } from "./pdfFooter";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { SlideView } from "../components/SlideView";
import { mediaLoading } from "../components/useMediaUrl";
import { isTauri } from "../lib/bridge";
import { richToPlain } from "../lib/richText";
import { t } from "../i18n/core";
import type { ResolvedSlide } from "../lib/types";
import type { lookFor } from "./useSlideLook";

type Look = ReturnType<typeof lookFor>;

/** Pixel width of the exported slides (16:9, so 1920 × 1080). */
const WIDTH = 1920;
/** Slides are laid out at this size, then drawn at WIDTH × HEIGHT. */
const LAYOUT_WIDTH = 1280;
const LAYOUT_HEIGHT = 720;

export type ExportFormat = "pdf" | "pptx";

export interface ExportProgress {
  done: number;
  total: number;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));

/** Waits until the slide's pictures have loaded and nothing is changing any more (at most ~10 s). */
async function settled(node: HTMLElement) {
  await frame();
  await frame();
  let last = "";
  for (let i = 0; i < 100; i++) {
    await delay(100);
    const images = [...node.querySelectorAll("img")];
    const loading =
      mediaLoading() || images.some((img) => !img.complete) || node.querySelector("[data-loading-media]") !== null;
    const now = `${images.length}:${node.innerHTML.length}`;
    if (!loading && now === last) return;
    last = now;
  }
}

/** The words on a slide, for speaker notes. */
export function slideText(slide: ResolvedSlide): string {
  const parts: string[] = [];
  if (slide.title) parts.push(slide.title);
  if (slide.lines.length > 0 && !slide.rich) parts.push(slide.lines.join("\n"));
  if (slide.rich) parts.push(richToPlain(slide.rich.body));
  const notice = (e: { title: string; when?: string; where?: string; details?: string }) =>
    [e.title, [e.when, e.where].filter(Boolean).join(", "), e.details].filter(Boolean).join("\n");
  if (slide.announcements) parts.push(...slide.announcements.entries.map(notice));
  if (slide.carousel)
    for (const g of slide.carousel.groups) parts.push([g.name, ...g.entries.filter((e) => e.title.trim()).map(notice)].join("\n"));
  if (slide.spotlight) for (const b of slide.spotlight.blocks) parts.push([b.title, b.text].filter(Boolean).join("\n"));
  if (slide.offering) {
    const o = slide.offering;
    parts.push(...[o.message, o.reference, o.details, o.qr === "link" ? o.link : undefined].filter((p): p is string => !!p));
  }
  if (slide.contact) {
    if (slide.contact.message) parts.push(slide.contact.message);
    parts.push(
      Object.entries(slide.contact.channels)
        .filter(([, v]) => v?.trim())
        .map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${v}`)
        .join("\n"),
    );
  }
  if (slide.footer) parts.push(slide.footer);
  return parts.filter((p) => p.trim()).join("\n\n");
}

/** Draw each slide to a JPEG (data URL). */
export async function renderSlides(slides: ResolvedSlide[], look: (slide: ResolvedSlide) => Look, onProgress?: (p: ExportProgress) => void) {
  const { toJpeg } = await import("html-to-image");
  const host = document.createElement("div");
  // Off screen but laid out, so the slide fits its text exactly as on the projector.
  host.style.cssText = `position:fixed;left:-${LAYOUT_WIDTH * 3}px;top:0;width:${LAYOUT_WIDTH}px;height:${LAYOUT_HEIGHT}px;pointer-events:none;`;
  host.className = "wf-still";
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);
  const root = createRoot(host);
  const images: string[] = [];
  try {
    for (const [i, slide] of slides.entries()) {
      onProgress?.({ done: i, total: slides.length });
      const { theme, logo } = look(slide);
      flushSync(() =>
        root.render(
          <div style={{ width: LAYOUT_WIDTH, height: LAYOUT_HEIGHT }}>
            <SlideView key={slide.key} slide={slide} theme={theme} logo={logo} shownAt={Date.now()} />
          </div>,
        ),
      );
      await settled(host);
      images.push(
        await toJpeg(host.firstElementChild as HTMLElement, {
          width: LAYOUT_WIDTH,
          height: LAYOUT_HEIGHT,
          pixelRatio: WIDTH / LAYOUT_WIDTH,
          quality: 0.92,
          backgroundColor: "#000000",
          // Slides use the computer's own fonts; embedding the app's web fonts would only slow this down.
          skipFonts: true,
        }),
      );
    }
    onProgress?.({ done: slides.length, total: slides.length });
  } finally {
    root.unmount();
    host.remove();
  }
  return images;
}

const FOOTER = 30;

export async function makePdf(images: string[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  // The slide is 16:9 in points (13.33 × 7.5 inches, like a widescreen PowerPoint slide),
  // with a thin white strip under it for the WorshipFree mark.
  const page: [number, number] = [960, 540 + FOOTER];
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: page, compress: true });
  images.forEach((img, i) => {
    if (i > 0) doc.addPage(page, "landscape");
    doc.addImage(img, "JPEG", 0, 0, 960, 540, undefined, "FAST");
  });
  addBrandFooter(doc, await loadBrandIcon(), { fromBottom: 10, size: 10 });
  return doc.output("blob");
}

export async function makePptx(images: string[], slides: ResolvedSlide[], title: string): Promise<Blob> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = title;
  pptx.company = "WorshipFree";
  images.forEach((img, i) => {
    const s = pptx.addSlide();
    s.background = { color: "000000" };
    s.addImage({ data: img, x: 0, y: 0, w: "100%", h: "100%" });
    const notes = slideText(slides[i]);
    if (notes) s.addNotes(notes);
  });
  const zip = (await pptx.write({ outputType: "blob" })) as Blob;
  return new Blob([zip], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

/** A file name from the playlist name, keeping letters in any language. */
export function exportFileName(name: string, format: ExportFormat | "wfpack"): string {
  const base = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || t("template.service");
  return `${base}.${format}`;
}

/**
 * Save the file: in the desktop app the computer's Save dialog asks where; in a browser it
 * goes to the downloads folder. Returns false if the person cancelled.
 */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const data = new Uint8Array(await blob.arrayBuffer());
    return invoke<boolean>("save_export", data, { headers: { "x-name": encodeURIComponent(name) } });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** Draw, build and save a playlist in one go. */
export async function exportPlaylist(
  format: ExportFormat,
  name: string,
  slides: ResolvedSlide[],
  look: (slide: ResolvedSlide) => Look,
  onProgress?: (p: ExportProgress) => void,
): Promise<boolean> {
  const images = await renderSlides(slides, look, onProgress);
  const blob = format === "pdf" ? await makePdf(images) : await makePptx(images, slides, name);
  return saveFile(blob, exportFileName(name, format));
}
