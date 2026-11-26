// The small "WorshipFree" mark (icon and name) at the foot of every page of a PDF we make.

import type { jsPDF } from "jspdf";

let icon: Promise<string | null> | undefined;

/** The app icon as a data URL, or null if it can't be loaded (then only the name is printed). */
export function loadBrandIcon(): Promise<string | null> {
  icon ??= (async () => {
    try {
      const response = await fetch(new URL("icon-96.png", document.baseURI));
      if (!response.ok) return null;
      const blob = await response.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null; // e.g. in tests, where there is no page to load it from
    }
  })();
  return icon;
}

/**
 * Draw the icon and the name, centred, with their baseline `fromBottom` points above the
 * bottom of each page.
 */
export function addBrandFooter(doc: jsPDF, iconUrl: string | null, opts: { fromBottom: number; size?: number; color?: [number, number, number] }) {
  const size = opts.size ?? 9;
  const iconSize = size * 1.5;
  const gap = size * 0.5;
  const name = "WorshipFree";
  for (let page = 1; page <= doc.getNumberOfPages(); page++) {
    doc.setPage(page);
    const width = doc.internal.pageSize.getWidth();
    const height = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? [120, 124, 122]));
    const textWidth = doc.getTextWidth(name);
    const total = (iconUrl ? iconSize + gap : 0) + textWidth;
    let x = (width - total) / 2;
    const baseline = height - opts.fromBottom;
    if (iconUrl) {
      // The alias lets jsPDF store the picture once for all pages.
      doc.addImage(iconUrl, "PNG", x, baseline - iconSize * 0.78, iconSize, iconSize, "wf-icon", "FAST");
      x += iconSize + gap;
    }
    doc.text(name, x, baseline);
  }
}
