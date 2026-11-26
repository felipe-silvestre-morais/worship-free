import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { announcementIcon } from "../components/announcementIcons";
import { Field } from "../components/ui";
import type { AnnouncementGroup, AnnouncementIcon, ServiceStartItem } from "../lib/types";
import { AccentPicker, EntryList, IconPicker, newEntry } from "./AnnouncementsForm";
import { moveInArray } from "./appStore";
import { CountdownFields } from "./CountdownFields";
import { t, tk, type MessageKey, everyTranslation } from "../i18n/core";
import { useT } from "../i18n/react";

type Draft = Omit<ServiceStartItem, "id">;

/** Groups offered with one click; any name works. */
const PRESETS: { name: MessageKey; icon: AnnouncementIcon }[] = [
  { name: "group.prayer", icon: "praying-hands" },
  { name: "group.bibleStudy", icon: "book-open" },
  { name: "group.men", icon: "mars" },
  { name: "group.ladies", icon: "venus" },
  { name: "group.children", icon: "baby" },
  { name: "group.youth", icon: "flame" },
  { name: "group.fellowship", icon: "heart-handshake" },
  { name: "group.missions", icon: "globe" },
];

export function newGroup(name = "", icon: AnnouncementIcon = "megaphone"): AnnouncementGroup {
  return { id: crypto.randomUUID(), name, icon, entries: [newEntry()] };
}

/** What a new service start slide begins with. */
export function starterGroups(): AnnouncementGroup[] {
  return [newGroup(t("group.prayer"), "praying-hands"), newGroup(t("group.bibleStudy"), "book-open")];
}

/** The form for the service start slide: countdown, timing, and the groups of notices. */
export function ServiceStartForm({ draft, update, onFocus }: { draft: Draft; update: (changes: Partial<Draft>) => void; onFocus?: (id: string | null) => void }) {
  const [openId, setOpenId] = useState<string | null>(draft.groups[0]?.id ?? null);
  useEffect(() => onFocus?.(openId), [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  const setGroups = (groups: AnnouncementGroup[]) => update({ groups });
  const setGroup = (id: string, changes: Partial<AnnouncementGroup>) => setGroups(draft.groups.map((g) => (g.id === id ? { ...g, ...changes } : g)));
  const add = (name?: string, icon?: AnnouncementIcon) => {
    const group = newGroup(name, icon);
    setGroups([...draft.groups, group]);
    setOpenId(group.id);
  };
  const t = useT();
  const presets = PRESETS.map((p) => ({ name: tk(p.name), icon: p.icon }));
  const unused = presets.filter((p) => !draft.groups.some((g) => g.name.trim().toLowerCase() === p.name.toLowerCase()));

  return (
    <div className="space-y-5">
      <Field label={t("form.title")}>
        <input className="field" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder={t(draft.countdown.mode === "manual" ? "start.titleSoon" : "start.titlePlaceholder")} />
      </Field>
      <CountdownFields
        allowManual
        value={draft.countdown}
        onChange={(countdown) => {
          // Swap the ready-made title to suit: "Service starts in" needs a clock, "soon" does not.
          const manual = countdown.mode === "manual";
          const from = everyTranslation(manual ? "start.titlePlaceholder" : "start.titleSoon");
          const title = countdown.mode !== draft.countdown.mode && from.includes(draft.title.trim())
            ? t(manual ? "start.titleSoon" : "start.titlePlaceholder")
            : draft.title;
          update({ countdown, title });
        }}
      />
      <Field label={t("start.groupSeconds", { count: draft.seconds })}>
        <input
          type="range"
          min={4}
          max={30}
          value={draft.seconds}
          onChange={(e) => update({ seconds: Number(e.target.value) })}
          className="w-full accent-accent"
        />
      </Field>
      <AccentPicker value={draft.accent} onChange={(accent) => update({ accent })} />

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("start.groups")}</span>
        <ol className="space-y-2">
          {draft.groups.map((group, i) => {
            const open = openId === group.id;
            const Icon = announcementIcon(group.icon);
            const notices = group.entries.filter((e) => e.title.trim()).length;
            return (
              <li key={group.id} className={`rounded-lg border transition-colors ${open ? "border-accent/60 bg-surface" : "border-line bg-surface-2"}`}>
                <div className="flex items-center gap-2 p-2">
                  <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => setOpenId(open ? null : group.id)} aria-expanded={open}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md" style={{ background: draft.accent }}>
                      <Icon size={16} color={draft.accent === "#ffffff" ? "#111" : "#fff"} />
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-sm font-bold ${group.name ? "text-ink" : "text-ink-3"}`}>{group.name || t("start.newGroup")}</span>
                      <span className="block truncate text-xs text-ink-3">
                        {notices === 0 ? t("start.noNotices") : t("count.notice", { count: notices })}
                      </span>
                    </span>
                  </button>
                  <button className="btn btn-ghost btn-icon !h-7 !w-7" disabled={i === 0} onClick={() => setGroups(moveInArray(draft.groups, i, i - 1))} aria-label={t("common.moveUp")} title={t("common.moveUp")}>
                    <ChevronUp size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7"
                    disabled={i === draft.groups.length - 1}
                    onClick={() => setGroups(moveInArray(draft.groups, i, i + 1))}
                    aria-label={t("common.moveDown")}
                    title={t("common.moveDown")}
                  >
                    <ChevronDown size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7 hover:!text-danger"
                    onClick={() => setGroups(draft.groups.filter((g) => g.id !== group.id))}
                    aria-label={t("start.removeGroup")}
                    title={t("start.removeGroup")}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                {open && (
                  <div className="space-y-3 border-t border-line p-3">
                    <Field label={t("start.groupName")}>
                      <input className="field" value={group.name} onChange={(e) => setGroup(group.id, { name: e.target.value })} placeholder={t("group.men")} autoFocus />
                    </Field>
                    <IconPicker label={t("start.groupIcon")} value={group.icon} onChange={(icon) => setGroup(group.id, { icon })} />
                    <div>
                      <span className="mb-1.5 block text-xs text-ink-3">{t("start.groupNotices")}</span>
                      <EntryList entries={group.entries} accent={draft.accent} onChange={(entries) => setGroup(group.id, { entries })} />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {unused.map((p) => {
            const Icon = announcementIcon(p.icon);
            return (
              <button key={p.name} className="btn !h-8 !text-[13px]" onClick={() => add(p.name, p.icon)}>
                <Icon size={13} className="text-ink-3" /> {p.name}
              </button>
            );
          })}
          <button className="btn !h-8 !text-[13px]" onClick={() => add()}>
            <Plus size={13} className="text-ink-3" /> {t("start.otherGroup")}
          </button>
        </div>
      </div>
    </div>
  );
}
