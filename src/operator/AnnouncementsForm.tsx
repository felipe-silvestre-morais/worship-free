import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ANNOUNCEMENT_ICONS, announcementIcon } from "../components/announcementIcons";
import { Field, MediaPicker, Segmented } from "../components/ui";
import type { AnnouncementEntry, AnnouncementsItem } from "../lib/types";
import { moveInArray } from "./appStore";

type Draft = Omit<AnnouncementsItem, "id">;

/** Colours for the icon circles; the last swatch opens a colour picker. */
const ACCENTS = ["#e0a526", "#e4572e", "#2f9e6e", "#2b7bd6", "#8f5bd6", "#e0518d", "#ffffff"];

export function newEntry(): AnnouncementEntry {
  return { id: crypto.randomUUID(), icon: "megaphone", title: "" };
}

/** The form for a set of announcements: heading, layout, colour, and each notice. */
export function AnnouncementsForm({ draft, update }: { draft: Draft; update: (changes: Partial<Draft>) => void }) {
  const [openId, setOpenId] = useState<string | null>(draft.entries[0]?.id ?? null);
  const setEntries = (entries: AnnouncementEntry[]) => update({ entries });
  const setEntry = (id: string, changes: Partial<AnnouncementEntry>) =>
    setEntries(draft.entries.map((e) => (e.id === id ? { ...e, ...changes } : e)));

  const add = () => {
    const entry = newEntry();
    setEntries([...draft.entries, entry]);
    setOpenId(entry.id);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <Field label="Heading">
          <input className="field" value={draft.heading} onChange={(e) => update({ heading: e.target.value })} placeholder="This week" />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-bold text-ink-2">Show</span>
          <Segmented
            ariaLabel="How to show the notices"
            value={draft.layout}
            onChange={(layout) => update({ layout })}
            options={[
              { value: "together", label: "Together", title: "Up to four notices on each slide" },
              { value: "single", label: "One per slide" },
            ]}
          />
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">Icon colour</span>
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Icon colour">
          {ACCENTS.map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={draft.accent === c}
              aria-label={c}
              onClick={() => update({ accent: c })}
              className={`h-7 w-7 rounded-full ring-1 ring-black/15 transition-transform hover:scale-110 ${
                draft.accent === c ? "outline-2 outline-offset-2 outline-accent" : ""
              }`}
              style={{ background: c, outlineStyle: draft.accent === c ? "solid" : undefined }}
            />
          ))}
          <label className="ml-1 flex items-center gap-1.5 text-xs text-ink-3" title="Any colour">
            <input type="color" value={draft.accent} onChange={(e) => update({ accent: e.target.value })} className="h-7 w-9 cursor-pointer rounded border border-line bg-surface p-0.5" />
            Other
          </label>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">Notices</span>
        <ol className="space-y-2">
          {draft.entries.map((entry, i) => {
            const open = openId === entry.id;
            const Icon = announcementIcon(entry.icon);
            return (
              <li key={entry.id} className={`rounded-lg border transition-colors ${open ? "border-accent/60 bg-surface" : "border-line bg-surface-2"}`}>
                <div className="flex items-center gap-2 p-2">
                  <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => setOpenId(open ? null : entry.id)} aria-expanded={open}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: draft.accent }}>
                      <Icon size={16} color={draft.accent === "#ffffff" ? "#111" : "#fff"} />
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-sm font-bold ${entry.title ? "text-ink" : "text-ink-3"}`}>{entry.title || "New notice"}</span>
                      {(entry.when || entry.where) && <span className="block truncate text-xs text-ink-3">{[entry.when, entry.where].filter(Boolean).join(", ")}</span>}
                    </span>
                  </button>
                  <button className="btn btn-ghost btn-icon !h-7 !w-7" disabled={i === 0} onClick={() => setEntries(moveInArray(draft.entries, i, i - 1))} aria-label="Move up" title="Move up">
                    <ChevronUp size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7"
                    disabled={i === draft.entries.length - 1}
                    onClick={() => setEntries(moveInArray(draft.entries, i, i + 1))}
                    aria-label="Move down"
                    title="Move down"
                  >
                    <ChevronDown size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7 hover:!text-danger"
                    onClick={() => setEntries(draft.entries.filter((e) => e.id !== entry.id))}
                    aria-label="Remove notice"
                    title="Remove notice"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {open && (
                  <div className="space-y-3 border-t border-line p-3">
                    <div>
                      <span className="mb-1.5 block text-xs text-ink-3">Icon</span>
                      <div className="grid grid-cols-8 gap-1" role="radiogroup" aria-label="Icon">
                        {ANNOUNCEMENT_ICONS.map(({ id, icon: I, name }) => (
                          <button
                            key={id}
                            role="radio"
                            aria-checked={entry.icon === id}
                            aria-label={name}
                            title={name}
                            onClick={() => setEntry(entry.id, { icon: id })}
                            className={`flex h-8 items-center justify-center rounded-md transition-colors ${
                              entry.icon === id ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-3"
                            }`}
                          >
                            <I size={16} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <Field label="Title">
                      <input className="field" value={entry.title} onChange={(e) => setEntry(entry.id, { title: e.target.value })} placeholder="Church picnic" autoFocus />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="When">
                        <input className="field" value={entry.when ?? ""} onChange={(e) => setEntry(entry.id, { when: e.target.value })} placeholder="Saturday 6 Dec, 1 pm" />
                      </Field>
                      <Field label="Where">
                        <input className="field" value={entry.where ?? ""} onChange={(e) => setEntry(entry.id, { where: e.target.value })} placeholder="Church hall" />
                      </Field>
                    </div>
                    <Field label="Details">
                      <textarea
                        className="field h-20 resize-y"
                        value={entry.details ?? ""}
                        onChange={(e) => setEntry(entry.id, { details: e.target.value })}
                        placeholder="Bring something to share. Everyone welcome."
                      />
                    </Field>
                    <div>
                      <span className="mb-1.5 block text-xs text-ink-3">Picture (optional)</span>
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
          <Plus size={15} /> Add a notice
        </button>
      </div>
    </div>
  );
}
