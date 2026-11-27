import { ArrowDown, ArrowUp, BookOpen, Heading, LayoutTemplate, Music, Plus, Timer, Trash2, Type, X } from "lucide-react";
import { useState } from "react";
import { ConfirmButton, EmptyState, Modal } from "../components/ui";
import type { ItemData, PlaylistItem, ServiceTemplate } from "../lib/types";
import { datedName } from "../lib/templates";
import { activePlaylist, moveInArray, useAppStore } from "./appStore";
import { kindName } from "./ItemEditor";
import { describe } from "./PlaylistPanel";
import { t, tk, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";

const ADD: { label: MessageKey; icon: typeof Music; item: () => ItemData }[] = [
  { label: "kind.section", icon: Heading, item: () => ({ kind: "section", title: "" }) },
  { label: "templates.songSlot", icon: Music, item: () => ({ kind: "placeholder", label: t("template.song"), accepts: "song" }) },
  { label: "templates.readingSlot", icon: BookOpen, item: () => ({ kind: "placeholder", label: t("template.reading"), accepts: "scripture" }) },
  { label: "templates.slideSlot", icon: Type, item: () => ({ kind: "placeholder", label: t("templates.slide"), accepts: "slide" }) },
  {
    label: "kind.countdown",
    icon: Timer,
    item: () => ({ kind: "countdown", title: t("template.startsSoon"), countdown: { mode: "duration", seconds: 300, until: "10:30", advance: true } }),
  },
];

/** Make, change and use service templates (the usual order of a service). */
export function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const templates = useAppStore((s) => s.templates);
  const playlist = useAppStore(activePlaylist);
  const songs = useAppStore((s) => s.songs);
  const saveTemplate = useAppStore((s) => s.saveTemplate);
  const deleteTemplate = useAppStore((s) => s.deleteTemplate);
  const saveAsTemplate = useAppStore((s) => s.saveAsTemplate);
  const createFrom = useAppStore((s) => s.createPlaylistFromTemplate);
  const [selectedId, setSelectedId] = useState<string | undefined>(templates[0]?.id);
  const [asSlots, setAsSlots] = useState(true);
  const t = useT();

  const selected = templates.find((tpl) => tpl.id === selectedId) ?? templates[0];
  const songTitle = (item: ItemData) =>
    item.kind === "song" ? songs.find((s) => s.id === item.songId)?.title : undefined;

  const change = (changes: Partial<ServiceTemplate>) => selected && saveTemplate({ ...selected, ...changes });
  const changeItem = (index: number, item: ItemData) =>
    selected && change({ items: selected.items.map((x, i) => (i === index ? item : x)) });

  const newTemplate = () => {
    const tpl: ServiceTemplate = { id: crypto.randomUUID(), name: t("templates.newName"), items: [] };
    saveTemplate(tpl);
    setSelectedId(tpl.id);
  };

  const fromPlaylist = () => setSelectedId(saveAsTemplate(playlist.id, playlist.name || t("templates.myService"), asSlots));

  const use = () => {
    if (!selected) return;
    createFrom(selected.id, datedName(selected.name));
    onClose();
  };

  return (
    <Modal
      title={t("templates.title")}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("common.close")}
          </button>
          <button className="btn btn-primary" onClick={use} disabled={!selected}>
            <LayoutTemplate size={15} /> {t("templates.use")}
          </button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <ul className="space-y-1" role="listbox" aria-label={t("templates.list")}>
            {templates.map((tpl) => (
              <li key={tpl.id}>
                <button
                  role="option"
                  aria-selected={tpl.id === selected?.id}
                  className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm ${
                    tpl.id === selected?.id ? "border-accent/50 bg-accent-soft font-bold text-accent-text" : "border-transparent text-ink hover:bg-surface-2"
                  }`}
                  onClick={() => setSelectedId(tpl.id)}
                >
                  <span className="truncate">{tpl.name || t("templates.untitled")}</span>
                  <span className="ml-auto shrink-0 text-xs font-normal text-ink-3">{tpl.items.length}</span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn w-full" onClick={newTemplate}>
            <Plus size={15} /> {t("templates.newEmpty")}
          </button>
          <div className="rounded-lg border border-line bg-surface-2 p-3">
            <div className="text-[13px] font-bold text-ink-2">{t("templates.saveCurrent")}</div>
            <p className="mt-0.5 truncate text-xs text-ink-3">{playlist.name || t("common.untitled")}, {t("count.item", { count: playlist.items.length })}</p>
            <label className="mt-2 flex items-start gap-2 text-[13px] text-ink">
              <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={asSlots} onChange={(e) => setAsSlots(e.target.checked)} />
              {t("templates.asSlots")}
            </label>
            <button className="btn mt-2.5 h-auto min-h-9 w-full whitespace-normal" onClick={fromPlaylist} disabled={playlist.items.length === 0}>
              {t("templates.saveAs")}
            </button>
          </div>
        </div>

        {selected ? (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <input
                className="field heading !text-[19px]"
                value={selected.name}
                onChange={(e) => change({ name: e.target.value })}
                aria-label={t("templates.name")}
              />
              <ConfirmButton
                className="btn btn-ghost btn-icon hover:!text-danger"
                heading={t("confirm.deleteNamed", { name: selected.name || t("templates.untitled") })}
                message={t("confirm.templateText")}
                title={t("templates.deleteTitle")}
                onConfirm={() => {
                  deleteTemplate(selected.id);
                  setSelectedId(undefined);
                }}
              >
                <Trash2 size={15} />
              </ConfirmButton>
            </div>

            <ol className="scroll-quiet mt-3 max-h-[46vh] space-y-1 overflow-auto pr-1">
              {selected.items.map((item, i) => (
                <li
                  key={i}
                  className={`flex items-center gap-2 rounded-lg px-2 py-1 ${
                    item.kind === "section"
                      ? "mt-2 first:mt-0"
                      : item.kind === "placeholder"
                        ? "border border-dashed border-line-strong"
                        : "border border-line bg-surface"
                  }`}
                >
                  {item.kind === "section" ? (
                    <input
                      className="field !h-8 min-w-0 flex-1 border-transparent bg-transparent font-serif !text-[15.5px] font-semibold !text-accent-text"
                      value={item.title}
                      placeholder={t("playlist.sectionName")}
                      onChange={(e) => changeItem(i, { ...item, title: e.target.value })}
                      aria-label={t("playlist.sectionName")}
                    />
                  ) : item.kind === "placeholder" ? (
                    <>
                      <span className="w-28 shrink-0 truncate text-xs text-ink-3">
                        {item.accepts === "song" ? t("templates.songSlot") : item.accepts === "scripture" ? t("templates.readingSlot") : t("templates.slideSlot")}
                      </span>
                      <input
                        className="field !h-8 min-w-0 flex-1 !text-sm italic"
                        value={item.label}
                        onChange={(e) => changeItem(i, { ...item, label: e.target.value })}
                        aria-label={t("templates.slotName")}
                      />
                    </>
                  ) : (
                    <>
                      <span className="w-28 shrink-0 truncate text-xs text-ink-3">{kindName(item.kind)}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">
                        {songTitle(item) ?? describe({ ...item, id: "" } as PlaylistItem, undefined)}
                      </span>
                    </>
                  )}
                  <div className="flex shrink-0">
                    <button
                      className="btn btn-ghost btn-icon !h-7 !w-7"
                      disabled={i === 0}
                      onClick={() => change({ items: moveInArray(selected.items, i, i - 1) })}
                      aria-label={t("common.moveUp")}
                      title={t("common.moveUp")}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon !h-7 !w-7"
                      disabled={i === selected.items.length - 1}
                      onClick={() => change({ items: moveInArray(selected.items, i, i + 1) })}
                      aria-label={t("common.moveDown")}
                      title={t("common.moveDown")}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon !h-7 !w-7 hover:!text-danger"
                      onClick={() => change({ items: selected.items.filter((_, j) => j !== i) })}
                      aria-label={t("common.remove")}
                      title={t("common.remove")}
                    >
                      <X size={15} />
                    </button>
                  </div>
                </li>
              ))}
              {selected.items.length === 0 && (
                <li className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-ink-3">
                  {t("templates.emptyOrder")}
                </li>
              )}
            </ol>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
              <span className="mr-1 text-[13px] font-bold text-ink-2">{t("common.add")}</span>
              {ADD.map(({ label, icon: Icon, item }) => (
                <button key={label} className="btn" onClick={() => change({ items: [...selected.items, item()] })}>
                  <Icon size={14} className="text-ink-3" /> {tk(label)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-3">{t("templates.slotsHelp")}</p>
          </div>
        ) : (
          <EmptyState icon={<LayoutTemplate size={20} />} title={t("templates.emptyTitle")}>
            {t("templates.emptyText")}
          </EmptyState>
        )}
      </div>
    </Modal>
  );
}
