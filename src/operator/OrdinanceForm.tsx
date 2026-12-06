import { Ban, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Field } from "../components/ui";
import { useT } from "../i18n/react";
import { putMedia } from "../lib/media";
import { ORDINANCES, ordinancePictureUrl, type OrdinancePicture } from "../lib/ordinances";
import { DEFAULT_SLIDE_PICTURE, type OrdinanceItem } from "../lib/types";
import { PictureFields } from "./InfoForms";

type OrdinanceDraft = Omit<OrdinanceItem, "id">;

/** Copy a picture that ships with the app into the media store, so it travels with backups like any other. */
async function storePicture(picture: OrdinancePicture) {
  const blob = await fetch(ordinancePictureUrl(picture)).then((r) => {
    if (!r.ok) throw new Error(`${r.status}`);
    return r.blob();
  });
  return putMedia(new File([blob], picture.file, { type: blob.type || "image/jpeg" }));
}

/**
 * Communion and baptism slides: pick one of the pictures and verses that come with the app (or use
 * your own), then change the words if you like.
 */
export function OrdinanceForm({ draft, update, isNew }: { draft: OrdinanceDraft; update: (changes: Partial<OrdinanceDraft>) => void; isNew: boolean }) {
  const t = useT();
  const set = ORDINANCES[draft.kind];
  const [loading, setLoading] = useState<string | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const choosePicture = async (picture: OrdinancePicture | null) => {
    if (!picture) return update({ picture: undefined });
    setLoading(picture.id);
    try {
      const info = await storePicture(picture);
      const current = draftRef.current.picture;
      update({ picture: { ...DEFAULT_SLIDE_PICTURE, ...set.pictureLook, ...current, mediaId: info.id, name: picture.file } });
    } finally {
      setLoading(null);
    }
  };

  // A new slide starts with the first picture, so it looks finished straight away.
  useEffect(() => {
    if (isNew && !draft.picture) void choosePicture(set.pictures[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chosenFile = draft.picture?.mediaId ? draft.picture.name : undefined;
  const tile = (selected: boolean) =>
    `relative overflow-hidden rounded-md ring-1 transition-shadow ${selected ? "ring-[3px] ring-accent" : "ring-line hover:ring-2 hover:ring-accent/60"}`;

  return (
    <div className="space-y-4">
      <Field label={t("ordinance.heading")}>
        <input className="field" value={draft.title} onChange={(e) => update({ title: e.target.value })} />
      </Field>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("ordinance.picture")}</span>
        <div className="grid grid-cols-[repeat(4,minmax(0,1fr))] gap-2" role="radiogroup" aria-label={t("ordinance.picture")}>
          {set.pictures.map((p) => {
            const selected = chosenFile === p.file;
            return (
              <button
                key={p.id}
                role="radio"
                aria-checked={selected}
                aria-label={p.description}
                title={`${p.description}\n${t("ordinance.photoBy", { credit: p.credit })}`}
                className={tile(selected)}
                onClick={() => void choosePicture(p)}
                disabled={loading !== null}
              >
                <img src={ordinancePictureUrl(p)} alt="" className="aspect-video w-full object-cover" draggable={false} loading="lazy" />
                {selected && (
                  <span className="absolute top-1 right-1 rounded-full bg-accent p-0.5 text-white">
                    <Check size={11} />
                  </span>
                )}
                {loading === p.id && <span className="absolute inset-0 animate-pulse bg-white/30" />}
              </button>
            );
          })}
          <button
            role="radio"
            aria-checked={!draft.picture?.mediaId}
            className={`${tile(!draft.picture?.mediaId)} flex aspect-video flex-col items-center justify-center gap-1 bg-surface-2 text-[11px] text-ink-3`}
            onClick={() => void choosePicture(null)}
          >
            <Ban size={15} />
            {t("ordinance.noPicture")}
          </button>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("ordinance.verse")}</span>
        <div className="scroll-quiet max-h-56 space-y-1.5 overflow-auto pr-1" role="radiogroup" aria-label={t("ordinance.verse")}>
          {set.verses.map((v) => {
            const selected = draft.reference === v.ref && draft.text === v.text;
            return (
              <button
                key={v.ref}
                role="radio"
                aria-checked={selected}
                className={`block w-full rounded-lg border px-3 py-2 text-left ${selected ? "border-accent/60 bg-accent-soft" : "border-line hover:bg-surface-2"}`}
                onClick={() => update({ reference: v.ref, text: v.text, version: "WEB" })}
              >
                <span className={`block text-[13px] font-bold ${selected ? "text-accent-text" : "text-ink"}`}>{v.ref}</span>
                <span className="line-clamp-2 block text-xs text-ink-2">{v.text}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-ink-3">{t("ordinance.versesSource")}</p>
      </div>

      <div className="grid grid-cols-[1fr_8rem] gap-2">
        <Field label={t("scripture.reference")}>
          <input className="field" value={draft.reference} onChange={(e) => update({ reference: e.target.value })} />
        </Field>
        <Field label={t("scripture.version")}>
          <input className="field" value={draft.version ?? ""} onChange={(e) => update({ version: e.target.value })} />
        </Field>
      </div>
      <Field label={t("scripture.text")}>
        <textarea className="field h-28" value={draft.text} onChange={(e) => update({ text: e.target.value })} />
      </Field>

      <PictureFields value={draft.picture} onChange={(picture) => update({ picture })} />
    </div>
  );
}
