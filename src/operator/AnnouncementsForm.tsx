import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ANNOUNCEMENT_ICONS, announcementIcon, iconName } from "../components/announcementIcons";
import { Field, MediaPicker, Segmented } from "../components/ui";
import { ANNOUNCEMENTS_PER_SLIDE, MAX_ANNOUNCEMENTS_PER_SLIDE } from "../lib/slides";
import type { AnnouncementEntry, AnnouncementIcon, AnnouncementsItem } from "../lib/types";
import { moveInArray } from "./appStore";
import { useT } from "../i18n/react";

type Draft = Omit<AnnouncementsItem, "id">;

/** Colours for the icon circles; the last swatch opens a colour picker. */
export const ACCENTS = ["#e0a526", "#e4572e", "#2f9e6e", "#2b7bd6", "#8f5bd6", "#e0518d", "#ffffff"];

export function newEntry(): AnnouncementEntry {
  return { id: crypto.randomUUID(), icon: "megaphone", title: "" };
}

/** The form for a set of announcements: heading, layout, colour, and each notice. */
export function AnnouncementsForm({ draft, update }: { draft: Draft; update: (changes: Partial<Draft>) => void }) {
  const perSlide = draft.perSlide ?? ANNOUNCEMENTS_PER_SLIDE;
  const t = useT();
  const columns = [
    { value: "0", label: t("notices.auto"), title: t("notices.autoTitle") },
    { value: "1", label: t("notices.list"), title: t("notices.listTitle") },
    { value: "2", label: "2", title: t("notices.columns", { count: 2 }) },
    { value: "3", label: "3", title: t("notices.columns", { count: 3 }) },
    { value: "4", label: "4", title: t("notices.columns", { count: 4 }) },
  ];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <Field label={t("notices.heading")}>
          <input className="field" value={draft.heading} onChange={(e) => update({ heading: e.target.value })} placeholder={t("notices.headingPlaceholder")} />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("notices.show")}</span>
          <Segmented
            ariaLabel={t("notices.showLabel")}
            value={draft.layout}
            onChange={(layout) => update({ layout })}
            options={[
              { value: "together", label: t("notices.together"), title: t("notices.togetherTitle") },
              { value: "single", label: t("notices.single") },
            ]}
          />
        </div>
      </div>

      {draft.layout === "together" && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-4">
          <div>
            <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("notices.layout")}</span>
            <Segmented
              ariaLabel={t("notices.layout")}
              value={String(draft.columns ?? 0)}
              onChange={(columns) => update({ columns: Number(columns) || undefined })}
              options={columns}
            />
          </div>
          <Field label={t("notices.perSlide")}>
            <select className="field" value={perSlide} onChange={(e) => update({ perSlide: Number(e.target.value) })}>
              {Array.from({ length: MAX_ANNOUNCEMENTS_PER_SLIDE }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === MAX_ANNOUNCEMENTS_PER_SLIDE ? t("notices.upTo", { n }) : n}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      <AccentPicker value={draft.accent} onChange={(accent) => update({ accent })} />

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("notices.notices")}</span>
        <EntryList entries={draft.entries} accent={draft.accent} onChange={(entries) => update({ entries })} />
      </div>
    </div>
  );
}

export function AccentPicker({ value, onChange, label }: { value: string; onChange: (accent: string) => void; label?: string }) {
  const t = useT();
  label ??= t("contact.iconColour");
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{label}</span>
      <div className="flex items-center gap-2" role="radiogroup" aria-label={label}>
        {ACCENTS.map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={value === c}
            aria-label={c}
            onClick={() => onChange(c)}
            className={`h-7 w-7 rounded-full ring-1 ring-black/15 transition-transform hover:scale-110 ${
              value === c ? "outline-2 outline-offset-2 outline-accent" : ""
            }`}
            style={{ background: c, outlineStyle: value === c ? "solid" : undefined }}
          />
        ))}
        <label className="ml-1 flex items-center gap-1.5 text-xs text-ink-3" title={t("notices.anyColour")}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-line bg-surface p-0.5" />
          {t("notices.otherColour")}
        </label>
      </div>
    </div>
  );
}

/** Grid of icons to choose from. */
export function IconPicker({ value, onChange, label }: { value: AnnouncementIcon; onChange: (icon: AnnouncementIcon) => void; label?: string }) {
  const t = useT();
  label ??= t("notices.icon");
  return (
    <div>
      <span className="mb-1.5 block text-xs text-ink-3">{label}</span>
      <div className="grid max-h-[8.5rem] grid-cols-8 gap-1 overflow-y-auto pr-1" role="radiogroup" aria-label={label}>
        {ANNOUNCEMENT_ICONS.map(({ id, icon: I }) => { const name = iconName(id); return (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            aria-label={name}
            title={name}
            onClick={() => onChange(id)}
            className={`flex h-8 items-center justify-center rounded-md transition-colors ${
              value === id ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-3"
            }`}
          >
            <I size={16} />
          </button>
        ); })}
      </div>
    </div>
  );
}

/** The notices of a set: each opens to edit its icon, title, time, place, details and picture. */
export function EntryList({
  entries,
  accent,
  onChange,
  addLabel,
}: {
  entries: AnnouncementEntry[];
  accent: string;
  onChange: (entries: AnnouncementEntry[]) => void;
  addLabel?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(entries[0]?.id ?? null);
  const t = useT();
  addLabel ??= t("notices.add");
  const setEntry = (id: string, changes: Partial<AnnouncementEntry>) => onChange(entries.map((e) => (e.id === id ? { ...e, ...changes } : e)));

  const add = () => {
    const entry = newEntry();
    onChange([...entries, entry]);
    setOpenId(entry.id);
  };

  return (
    <>
      <ol className="space-y-2">
        {entries.map((entry, i) => {
          const open = openId === entry.id;
          const Icon = announcementIcon(entry.icon);
          return (
            <li key={entry.id} className={`rounded-lg border transition-colors ${open ? "border-accent/60 bg-surface" : "border-line bg-surface-2"}`}>
              <div className="flex items-center gap-2 p-2">
                <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => setOpenId(open ? null : entry.id)} aria-expanded={open}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: accent }}>
                    <Icon size={16} color={accent === "#ffffff" ? "#111" : "#fff"} />
                  </span>
                  <span className="min-w-0">
                    <span className={`block truncate text-sm font-bold ${entry.title ? "text-ink" : "text-ink-3"}`}>{entry.title || t("notices.new")}</span>
                    {(entry.when || entry.where) && <span className="block truncate text-xs text-ink-3">{[entry.when, entry.where].filter(Boolean).join(", ")}</span>}
                  </span>
                </button>
                <button className="btn btn-ghost btn-icon !h-7 !w-7" disabled={i === 0} onClick={() => onChange(moveInArray(entries, i, i - 1))} aria-label={t("common.moveUp")} title={t("common.moveUp")}>
                  <ChevronUp size={16} />
                </button>
                <button
                  className="btn btn-ghost btn-icon !h-7 !w-7"
                  disabled={i === entries.length - 1}
                  onClick={() => onChange(moveInArray(entries, i, i + 1))}
                  aria-label={t("common.moveDown")}
                  title={t("common.moveDown")}
                >
                  <ChevronDown size={16} />
                </button>
                <button
                  className="btn btn-ghost btn-icon !h-7 !w-7 hover:!text-danger"
                  onClick={() => onChange(entries.filter((e) => e.id !== entry.id))}
                  aria-label={t("notices.remove")}
                  title={t("notices.remove")}
                >
                  <Trash2 size={15} />
                </button>
              </div>

              {open && (
                <div className="space-y-3 border-t border-line p-3">
                  <IconPicker value={entry.icon} onChange={(icon) => setEntry(entry.id, { icon })} />
                  <Field label={t("form.title")}>
                    <input className="field" value={entry.title} onChange={(e) => setEntry(entry.id, { title: e.target.value })} placeholder={t("notices.titlePlaceholder")} autoFocus />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("notices.when")}>
                      <input className="field" value={entry.when ?? ""} onChange={(e) => setEntry(entry.id, { when: e.target.value })} placeholder={t("notices.whenPlaceholder")} />
                    </Field>
                    <Field label={t("notices.where")}>
                      <input className="field" value={entry.where ?? ""} onChange={(e) => setEntry(entry.id, { where: e.target.value })} placeholder={t("notices.wherePlaceholder")} />
                    </Field>
                  </div>
                  <Field label={t("notices.details")}>
                    <textarea
                      className="field h-20 resize-y"
                      value={entry.details ?? ""}
                      onChange={(e) => setEntry(entry.id, { details: e.target.value })}
                      placeholder={t("notices.detailsPlaceholder")}
                    />
                  </Field>
                  <div>
                    <span className="mb-1.5 block text-xs text-ink-3">{t("notices.picture")}</span>
                    <MediaPicker
                      accept="image"
                      mediaId={entry.imageId}
                      name={entry.imageName}
                      onChange={(info) => setEntry(entry.id, { imageId: info.id, imageName: info.name })}
                      onClear={() => setEntry(entry.id, { imageId: undefined, imageName: undefined })}
                    />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button
        className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-sm text-ink-2 transition-colors hover:border-accent hover:text-accent-text"
        onClick={add}
      >
        <Plus size={15} /> {addLabel}
      </button>
    </>
  );
}
