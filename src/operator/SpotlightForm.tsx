import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Field, MediaPicker, Segmented } from "../components/ui";
import type { SpotlightBlock, SpotlightItem } from "../lib/types";
import { AccentPicker } from "./AnnouncementsForm";
import { moveInArray } from "./appStore";
import { useT } from "../i18n/react";

type Draft = Omit<SpotlightItem, "id">;

export function newBlock(): SpotlightBlock {
  return { id: crypto.randomUUID(), title: "", text: "" };
}

/** The form for the spotlight slide: how long each block stays, and the blocks themselves. */
export function SpotlightForm({ draft, update, onFocus }: { draft: Draft; update: (changes: Partial<Draft>) => void; onFocus?: (id: string | null) => void }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(draft.blocks[0]?.id ?? null);
  useEffect(() => onFocus?.(openId), [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  const setBlocks = (blocks: SpotlightBlock[]) => update({ blocks });
  const setBlock = (id: string, changes: Partial<SpotlightBlock>) => setBlocks(draft.blocks.map((b) => (b.id === id ? { ...b, ...changes } : b)));
  const add = () => {
    const block = newBlock();
    setBlocks([...draft.blocks, block]);
    setOpenId(block.id);
  };

  return (
    <div className="space-y-5">
      <Field label={t("form.title")}>
        <input className="field" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder={t("spotlight.titlePlaceholder")} />
      </Field>
      <Field label={t("spotlight.seconds", { count: draft.seconds })}>
        <input type="range" min={4} max={30} value={draft.seconds} onChange={(e) => update({ seconds: Number(e.target.value) })} className="w-full accent-accent" />
      </Field>
      <Field label={t("spotlight.pictureSide")}>
        <Segmented
          ariaLabel={t("spotlight.pictureSide")}
          value={draft.imageSide}
          onChange={(imageSide) => update({ imageSide })}
          options={[
            { value: "left", label: t("spotlight.left") },
            { value: "right", label: t("spotlight.right") },
          ]}
        />
      </Field>
      <AccentPicker label={t("form.accent")} value={draft.accent} onChange={(accent) => update({ accent })} />

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("spotlight.blocks")}</span>
        <ol className="space-y-2">
          {draft.blocks.map((block, i) => {
            const open = openId === block.id;
            return (
              <li key={block.id} className={`rounded-lg border transition-colors ${open ? "border-accent/60 bg-surface" : "border-line bg-surface-2"}`}>
                <div className="flex items-center gap-2 p-2">
                  <button className="min-w-0 flex-1 px-1 text-left" onClick={() => setOpenId(open ? null : block.id)} aria-expanded={open}>
                    <span className={`block truncate text-sm font-bold ${block.title ? "text-ink" : "text-ink-3"}`}>{block.title || t("spotlight.newBlock")}</span>
                    <span className="block truncate text-xs text-ink-3">{block.text.split("\n")[0] || t("spotlight.noText")}</span>
                  </button>
                  <button className="btn btn-ghost btn-icon !h-7 !w-7" disabled={i === 0} onClick={() => setBlocks(moveInArray(draft.blocks, i, i - 1))} aria-label={t("common.moveUp")} title={t("common.moveUp")}>
                    <ChevronUp size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7"
                    disabled={i === draft.blocks.length - 1}
                    onClick={() => setBlocks(moveInArray(draft.blocks, i, i + 1))}
                    aria-label={t("common.moveDown")}
                    title={t("common.moveDown")}
                  >
                    <ChevronDown size={16} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon !h-7 !w-7 hover:!text-danger"
                    onClick={() => setBlocks(draft.blocks.filter((b) => b.id !== block.id))}
                    aria-label={t("spotlight.removeBlock")}
                    title={t("spotlight.removeBlock")}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                {open && (
                  <div className="space-y-3 border-t border-line p-3">
                    <Field label={t("form.title")}>
                      <input className="field" value={block.title} onChange={(e) => setBlock(block.id, { title: e.target.value })} autoFocus />
                    </Field>
                    <Field label={t("spotlight.text")}>
                      <textarea className="field min-h-24" value={block.text} onChange={(e) => setBlock(block.id, { text: e.target.value })} />
                    </Field>
                    <div>
                      <span className="mb-1.5 block text-xs text-ink-3">{t("notices.picture")}</span>
                      <MediaPicker
                        accept="image"
                        mediaId={block.imageId}
                        name={block.imageName}
                        onChange={(info) => setBlock(block.id, { imageId: info.id, imageName: info.name })}
                        onClear={() => setBlock(block.id, { imageId: undefined, imageName: undefined })}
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
          <Plus size={15} /> {t("spotlight.addBlock")}
        </button>
      </div>
    </div>
  );
}
