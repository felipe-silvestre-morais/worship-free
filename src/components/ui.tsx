import { ImagePlus, Trash2, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatBytes, putMedia, type MediaInfo } from "../lib/media";
import { allThemes, themeName } from "../lib/themes";
import { t } from "../i18n/core";
import { useT } from "../i18n/react";
import type { SectionType, Theme } from "../lib/types";
import { useMediaUrl } from "./useMediaUrl";

/** Colour per section type, for chips in the editor and playlist. Works in light and dark mode. */
export const SECTION_CHIP: Record<SectionType, string> = {
  verse: "border-sky-600/30 bg-sky-500/10 text-sky-800 dark:border-sky-400/30 dark:text-sky-200",
  chorus: "border-amber-600/35 bg-amber-500/12 text-amber-900 dark:border-amber-400/35 dark:text-amber-200",
  refrain: "border-amber-600/35 bg-amber-500/12 text-amber-900 dark:border-amber-400/35 dark:text-amber-200",
  "pre-chorus": "border-orange-600/30 bg-orange-500/10 text-orange-900 dark:border-orange-400/30 dark:text-orange-200",
  bridge: "border-violet-600/30 bg-violet-500/10 text-violet-900 dark:border-violet-400/30 dark:text-violet-200",
  intro: "border-emerald-600/30 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/30 dark:text-emerald-200",
  interlude: "border-emerald-600/30 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/30 dark:text-emerald-200",
  outro: "border-emerald-600/30 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/30 dark:text-emerald-200",
  tag: "border-teal-600/30 bg-teal-500/10 text-teal-900 dark:border-teal-400/30 dark:text-teal-200",
  other: "border-slate-500/30 bg-slate-500/10 text-slate-800 dark:border-slate-400/30 dark:text-slate-200",
};

/** A centred dialog over the app. Escape or the close button closes it. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b100e]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal
      aria-label={title}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop ${wide ? "max-w-6xl" : "max-w-2xl"}`}
      >
        <header className="flex items-center gap-2 px-5 pt-4 pb-3">
          <h2 className="heading">{title}</h2>
          <button className="btn btn-ghost btn-icon ml-auto" onClick={onClose} aria-label={t("common.close")} title={t("common.closeEsc")}>
            <X size={18} />
          </button>
        </header>
        <div className="scroll-quiet min-h-0 flex-1 overflow-auto px-5 pb-5">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

/**
 * A small dialog that stops and asks before something that can't be taken back.
 * "danger" is red (deleting); "accent" is for a plain choice. Escape or a click outside cancels,
 * and the focus starts on Cancel, so a stray Enter or Space never confirms.
 */
export function AlertDialog({
  tone = "danger",
  icon,
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  tone?: "danger" | "accent";
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const titleId = useId();
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCancelRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const danger = tone === "danger";
  // Events here still bubble to React parents (a song row, a popup); keep them from acting.
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return createPortal(
    <div
      className="wf-dialog-backdrop fixed inset-0 z-[70] flex items-center justify-center bg-[#0b100e]/60 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal
      aria-labelledby={titleId}
      data-no-nav
      onMouseDown={(e) => {
        stop(e);
        if (e.target === e.currentTarget) onCancel();
      }}
      onPointerDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    >
      <div className="wf-dialog w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        <div className="flex gap-4 px-6 pt-6 pb-5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${danger ? "bg-danger/12 text-danger" : "bg-accent-soft text-accent-text"}`}
            aria-hidden
          >
            {icon ?? <Trash2 size={20} />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-serif text-[19px] leading-snug font-semibold text-ink [overflow-wrap:anywhere]">
              {title}
            </h2>
            {children && <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-6 py-3.5">
          <button ref={cancelRef} className="btn h-9 px-4" onClick={onCancel}>
            {cancelLabel ?? t("common.cancel")}
          </button>
          <button
            className={`btn h-9 px-4 font-bold ${danger ? "!border-danger !bg-danger !text-white hover:!opacity-90" : "btn-primary"}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * A button that opens a dialog asking "are you sure?" before it acts. Use it for anything
 * that deletes: `heading` says what is about to go, `message` what else it takes with it.
 */
export function ConfirmButton({
  onConfirm,
  children,
  heading,
  message,
  confirmLabel,
  className = "btn",
  disabled,
  title,
}: {
  onConfirm: () => void;
  children: ReactNode;
  /** The question at the top of the dialog, e.g. "Delete “Amazing Grace”?" */
  heading: string;
  /** Under the heading: what happens, and what stays. "This can't be undone." is added after it. */
  message?: ReactNode;
  /** Text of the red button (default: Delete). */
  confirmLabel?: string;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [asking, setAsking] = useState(false);
  const t = useT();
  return (
    <>
      <button className={className} disabled={disabled} title={title} aria-label={title} aria-haspopup="dialog" onClick={() => setAsking(true)}>
        {children}
      </button>
      {asking && (
        <AlertDialog
          title={heading}
          confirmLabel={confirmLabel ?? t("common.delete")}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {message && <p>{message}</p>}
          <p className="font-semibold text-ink">{t("confirm.cannotUndo")}</p>
        </AlertDialog>
      )}
    </>
  );
}

/** Pick an image or video file; it is saved to the media store and its id returned. */
export function MediaPicker({
  accept,
  mediaId,
  name,
  onChange,
  onClear,
}: {
  accept: "image" | "video" | "image-or-video";
  mediaId?: string;
  name?: string;
  onChange: (info: MediaInfo) => void;
  onClear?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [dragOver, setDragOver] = useState(false);
  const url = useMediaUrl(mediaId);
  const t = useT();
  const acceptAttr = accept === "image" ? "image/*" : accept === "video" ? "video/*" : "image/*,video/*";
  const isVideo = !!name?.match(/\.(mp4|webm|mov|m4v|ogv)$/i) || accept === "video";

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(undefined);
    setBusy(true);
    try {
      const info = await putMedia(file);
      if (file.size > 300 * 1024 * 1024) setError(t("media.large", { size: formatBytes(file.size) }));
      onChange(info);
    } catch (e) {
      setError(t("media.saveFailed", { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div
      className={`flex items-center gap-3 rounded-lg border border-dashed p-2 transition-colors ${dragOver ? "border-accent bg-accent-soft" : "border-line-strong"}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void pick(e.dataTransfer.files?.[0]);
      }}
    >
      <button
        type="button"
        className="flex aspect-video w-32 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-3 text-ink-3"
        onClick={() => inputRef.current?.click()}
        aria-label={t("media.choose")}
      >
        {url && isVideo ? (
          <video src={url} className="h-full w-full object-cover" muted />
        ) : url ? (
          <img src={url} alt="" className="h-full w-full object-contain" />
        ) : (
          <ImagePlus size={22} />
        )}
      </button>
      <div className="min-w-0 space-y-1.5">
        <div className="truncate text-sm text-ink">{busy ? t("media.saving") : (name ?? (mediaId ? t("media.stored") : t("media.drop")))}</div>
        <div className="flex gap-2">
          <button className="btn" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
            {mediaId ? t("media.replace") : t("media.choose")}
          </button>
          {mediaId && onClear && (
            <button className="btn btn-ghost" type="button" onClick={onClear}>
              {t("common.remove")}
            </button>
          )}
        </div>
        {error && <div className="text-xs text-danger">{error}</div>}
      </div>
      <input ref={inputRef} type="file" accept={acceptAttr} hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/** Theme dropdown. `inheritLabel` adds an "inherit" option (value undefined). */
export function ThemeSelect({
  themes,
  value,
  onChange,
  inheritLabel,
  className = "field",
  ariaLabel,
}: {
  themes: Theme[];
  value: string | undefined;
  onChange: (themeId: string | undefined) => void;
  inheritLabel?: string;
  className?: string;
  ariaLabel?: string;
}) {
  useT();
  return (
    <select className={className} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} aria-label={ariaLabel ?? t("common.theme")}>
      {inheritLabel && <option value="">{inheritLabel}</option>}
      {allThemes(themes).map((theme) => (
        <option key={theme.id} value={theme.id}>
          {themeName(theme)}
        </option>
      ))}
    </select>
  );
}

/** Label + control stacked, used in forms. */
export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

/** A row of mutually exclusive options that look like one control. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-[5px] ${size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-sm"} transition-colors ${
            value === o.value ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A small floating panel next to the element it is placed in (usually a wrapper around a button).
 * Drawn over the whole page so scrolling lists don't cut it off; opens upwards when there isn't
 * room below. Closes on a click outside or Escape.
 */
export function Popup({
  onClose,
  children,
  align = "right",
  className = "w-64",
}: {
  onClose: () => void;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  useLayoutEffect(() => {
    const el = panel.current;
    const anchor = marker.current?.parentElement?.getBoundingClientRect();
    if (!el || !anchor) return;
    const gap = 4;
    const margin = 8;
    const h = el.offsetHeight;
    const w = el.offsetWidth;
    const below = anchor.bottom + gap + h <= window.innerHeight - margin || anchor.top - gap - h < margin;
    const top = below ? Math.min(anchor.bottom + gap, window.innerHeight - margin - h) : anchor.top - gap - h;
    const left = align === "right" ? anchor.right - w : anchor.left;
    setPos({ top: Math.max(margin, top), left: Math.min(Math.max(margin, left), window.innerWidth - w - margin) });
  }, [align]);
  // Once placed, put the cursor in the first field (so typing doesn't reach the slide shortcuts).
  useEffect(() => {
    if (pos && !panel.current?.contains(document.activeElement)) panel.current?.querySelector<HTMLElement>("input, textarea")?.focus();
  }, [pos]);
  // Events inside the panel still bubble to React parents (e.g. a double-click on a song row); stop them here.
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <>
      <span ref={marker} hidden />
      {createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onPointerDown={onClose} aria-hidden />
          <div
            ref={panel}
            style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
            className={`z-[61] max-h-[80vh] overflow-auto rounded-xl border border-line bg-surface p-2 text-left shadow-pop ${className}`}
            onClick={stop}
            onDoubleClick={stop}
            onPointerDown={stop}
            data-no-nav
          >
            {children}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent-text">{icon}</div>
      <div className="font-serif text-[17px] font-semibold text-ink">{title}</div>
      {children && <div className="mt-1 max-w-64 text-sm text-ink-2">{children}</div>}
    </div>
  );
}
