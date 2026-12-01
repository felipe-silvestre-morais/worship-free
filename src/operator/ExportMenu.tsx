import type { Playlist } from "../lib/types";
import { useAppStore } from "./appStore";
import { printSongs, type PrintSong } from "./songPdf";
import { Download, Printer, FileText, ListOrdered, Presentation } from "lucide-react";
import { useState } from "react";
import { Popup } from "../components/ui";
import { useT } from "../i18n/react";
import { presenter } from "../lib/presenter";
import { kindName } from "./ItemEditor";
import { exportPlaylist, type ExportFormat, type ExportProgress } from "./exportPlaylist";
import { saveServicePlan } from "./servicePlan";
import { useSlideLook } from "./useSlideLook";

const FORMATS = [
  { format: "pdf", icon: FileText, label: "export.pdf", hint: "export.pdfHint" },
  { format: "pptx", icon: Presentation, label: "export.pptx", hint: "export.pptxHint" },
] as const satisfies { format: ExportFormat; icon: typeof FileText; label: string; hint: string }[];

/** Save the playlist's slides as a PDF or PowerPoint file. */
export function ExportMenu({ playlist }: { playlist: Playlist }) {
  const name = playlist.name;
  const library = useAppStore((s) => s.songs);
  const churchName = useAppStore((s) => s.church.name);
  const songs: PrintSong[] = playlist.items.flatMap((item) => {
    if (item.kind !== "song") return [];
    const song = library.find((s) => s.id === item.songId);
    return song ? [{ song, arrangement: item.arrangement }] : [];
  });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<ExportProgress | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const look = useSlideLook();
  const t = useT();

  const run = async (format: ExportFormat) => {
    const slides = presenter.getState().slides;
    if (slides.length === 0) return;
    setMessage(null);
    setBusy({ done: 0, total: slides.length });
    try {
      const saved = await exportPlaylist(format, name, slides, look, setBusy);
      setMessage(saved ? { text: t("export.saved", { count: slides.length }) } : null);
      if (saved) setTimeout(() => setOpen(false), 1400);
    } catch (e) {
      setMessage({ text: t("export.failed", { error: e instanceof Error ? e.message : String(e) }), error: true });
    } finally {
      setBusy(null);
    }
  };

  const printAll = async () => {
    setMessage(null);
    setBusy({ done: 0, total: 1 });
    try {
      const saved = await printSongs(songs, t("export.songsFile", { name: name || t("template.service") }));
      setMessage(saved ? { text: t("export.songsSaved", { count: songs.length }) } : null);
      if (saved) setTimeout(() => setOpen(false), 1400);
    } catch (e) {
      setMessage({ text: t("export.failed", { error: e instanceof Error ? e.message : String(e) }), error: true });
    } finally {
      setBusy(null);
    }
  };

  const savePlan = async () => {
    setMessage(null);
    setBusy({ done: 0, total: 1 });
    try {
      const fileName = t("export.planFile", { name: name || t("template.service") });
      const saved = await saveServicePlan({ name, churchName, items: playlist.items, songs: library, kindName }, fileName);
      setMessage(saved ? { text: t("export.planSaved") } : null);
      if (saved) setTimeout(() => setOpen(false), 1400);
    } catch (e) {
      setMessage({ text: t("export.failed", { error: e instanceof Error ? e.message : String(e) }), error: true });
    } finally {
      setBusy(null);
    }
  };

  const count = presenter.getState().slides.length;

  return (
    <div className="relative">
      <button
        className={`btn btn-ghost btn-icon ${open ? "!bg-accent-soft !text-accent-text" : ""}`}
        onClick={() => setOpen(!open)}
        title={t("export.button")}
        aria-label={t("export.button")}
        aria-expanded={open}
      >
        <Download size={16} />
      </button>
      {open && (
        <Popup onClose={() => !busy && setOpen(false)} className="w-80">
          <div className="px-1.5 pt-0.5 pb-1 text-[13px] font-bold text-ink-2">{t("export.heading")}</div>
          {count === 0 ? (
            <p className="px-1.5 pb-1 text-xs text-ink-3">{t("export.empty")}</p>
          ) : (
            FORMATS.map(({ format, icon: Icon, label, hint }) => (
              <button
                key={format}
                disabled={!!busy}
                className="flex w-full items-start gap-2.5 rounded-md px-1.5 py-2 text-left hover:bg-surface-2 disabled:opacity-50"
                onClick={() => void run(format)}
              >
                <Icon size={16} className="mt-0.5 shrink-0 text-ink-3" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{t(label)}</span>
                  <span className="block text-xs text-ink-3">{t(hint)}</span>
                </span>
              </button>
            ))
          )}
          {playlist.items.length > 0 && (
            <button
              disabled={!!busy}
              className="flex w-full items-start gap-2.5 rounded-md px-1.5 py-2 text-left hover:bg-surface-2 disabled:opacity-50"
              onClick={() => void savePlan()}
            >
              <ListOrdered size={16} className="mt-0.5 shrink-0 text-ink-3" />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{t("export.plan")}</span>
                <span className="block text-xs text-ink-3">{t("export.planHint")}</span>
              </span>
            </button>
          )}
          {songs.length > 0 && (
            <button
              disabled={!!busy}
              className="flex w-full items-start gap-2.5 rounded-md px-1.5 py-2 text-left hover:bg-surface-2 disabled:opacity-50"
              onClick={() => void printAll()}
            >
              <Printer size={16} className="mt-0.5 shrink-0 text-ink-3" />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{t("export.songs")}</span>
                <span className="block text-xs text-ink-3">{t("export.songsHint", { count: songs.length })}</span>
              </span>
            </button>
          )}
          {busy && (
            <div className="px-1.5 pt-1.5 pb-1" role="status">
              <div className="mb-1 text-xs text-ink-2">
                {t("export.drawing", { n: Math.min(busy.done + 1, busy.total), total: busy.total })}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(busy.done / busy.total) * 100}%` }} />
              </div>
            </div>
          )}
          {message && (
            <p role="status" className={`px-1.5 pt-1.5 pb-1 text-xs ${message.error ? "text-danger" : "text-accent-text"}`}>
              {message.text}
            </p>
          )}
          {!busy && count > 0 && (
            <p className="border-t border-line px-1.5 pt-1.5 pb-0.5 text-[11.5px] text-ink-3">
              {t("export.note")}
            </p>
          )}
        </Popup>
      )}
    </div>
  );
}
