import { useState } from "react";
import { SlideView } from "../components/SlideView";
import { Field, MediaPicker, Modal, ThemeSelect } from "../components/ui";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import { DEFAULT_TEXT_LAYOUT, type CountdownConfig, type PlaylistItem, type TextSlideItem } from "../lib/types";
import { activePlaylist, useAppStore, type NewItem } from "./appStore";
import { AnnouncementsForm, newEntry } from "./AnnouncementsForm";
import { ServiceStartForm, starterGroups } from "./ServiceStartForm";
import { newBlock, SpotlightForm } from "./SpotlightForm";
import { ContactForm, OfferingForm, PictureFields } from "./InfoForms";
import { OrdinanceForm } from "./OrdinanceForm";
import { ORDINANCES } from "../lib/ordinances";
import { CanvasEditor } from "./CanvasEditor";
import { CountdownFields } from "./CountdownFields";
import { useSlideLook } from "./useSlideLook";
import { automaticName } from "./describeItem";
import { t, tk, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";

export type EditableKind = Exclude<PlaylistItem["kind"], "song" | "section" | "placeholder">;

const KIND_KEYS: Record<PlaylistItem["kind"], MessageKey> = {
  song: "kind.song",
  text: "kind.text",
  scripture: "kind.scripture",
  image: "kind.image",
  video: "kind.video",
  countdown: "kind.countdown",
  announcements: "kind.announcements",
  servicestart: "kind.servicestart",
  spotlight: "kind.spotlight",
  offering: "kind.offering",
  contact: "kind.contact",
  communion: "kind.communion",
  baptism: "kind.baptism",
  blank: "kind.blank",
  section: "kind.section",
  placeholder: "kind.placeholder",
};

/** "Scripture", "Countdown"…: the name of a kind of playlist item, in the app's language. */
export const kindName = (kind: PlaylistItem["kind"]): string => tk(KIND_KEYS[kind]);

const DEFAULT_COUNTDOWN: CountdownConfig = { mode: "duration", seconds: 300, until: "10:30", endText: "" };

export function newItem(kind: EditableKind): NewItem {
  switch (kind) {
    case "text":
      return { kind, title: "", body: "", layout: { ...DEFAULT_TEXT_LAYOUT } };
    case "scripture":
      return { kind, reference: "", title: "", version: "", text: "" };
    case "image":
      return { kind, mediaId: "", fit: "contain", caption: "" };
    case "video":
      return { kind, mediaId: "", fit: "contain", loop: false, muted: false };
    case "countdown":
      return { kind, title: t("start.titlePlaceholder"), countdown: { ...DEFAULT_COUNTDOWN } };
    case "announcements":
      return { kind, heading: t("notices.headingPlaceholder"), entries: [newEntry()], layout: "together", accent: "#e0a526" };
    case "servicestart":
      return {
        kind,
        title: t("start.titlePlaceholder"),
        countdown: { ...DEFAULT_COUNTDOWN, advance: true },
        groups: starterGroups(),
        seconds: 8,
        accent: "#e0a526",
      };
    case "spotlight":
      return { kind, title: "", blocks: [newBlock()], seconds: 8, accent: "#e0a526", imageSide: "right" };
    case "offering":
      return {
        kind,
        title: t("offering.titlePlaceholder"),
        message: t("offering.defaultMessage"),
        reference: t("offering.defaultReference"),
        details: "",
        qr: "none",
        qrLabel: t("offering.qrLabelPlaceholder"),
        accent: "#e0a526",
      };
    case "contact":
      return { kind, title: t("contact.titlePlaceholder"), message: "", channels: {}, showLogo: true, websiteQr: false, accent: "#e0a526" };
    case "communion":
    case "baptism": {
      const verse = ORDINANCES[kind].verses[0];
      return { kind, title: tk(ORDINANCES[kind].defaultTitle), reference: verse.ref, version: "WEB", text: verse.text };
    }
    case "blank":
      return { kind };
  }
}

/** What to open the slide editor on, and where to save the result. */
export interface ItemEditRequest {
  /** Edit this item, or create a new one of `kind`. */
  item?: PlaylistItem;
  kind?: EditableKind;
  /** Save somewhere other than the active playlist (the slides library, a template slot). */
  onSave?: (item: NewItem) => void;
  /** Text of the save button when `onSave` is given. */
  saveLabel?: string;
}

interface Props {
  /** Edit this item, or create a new one of `kind`. */
  item?: PlaylistItem;
  kind?: EditableKind;
  onClose: () => void;
  /** Save somewhere other than the active playlist (the slides library, a template slot). */
  onSave?: (item: NewItem) => void;
  /** Text of the save button when `onSave` is given. */
  saveLabel?: string;
}

/** Create or edit a non-song slide. Text slides open the canvas editor; the others a form. */
export function ItemEditor(props: Props) {
  const kind = props.item?.kind ?? props.kind;
  if (kind === "text")
    return (
      <CanvasEditor
        item={props.item as TextSlideItem | undefined}
        onClose={props.onClose}
        onSave={props.onSave}
        saveLabel={props.saveLabel}
      />
    );
  return <FormItemEditor {...props} />;
}

/** Scripture, announcements, image, video, countdown or blank. */
function FormItemEditor({ item, kind, onClose, onSave, saveLabel }: Props) {
  const state = useAppStore();
  const playlist = activePlaylist(state);
  const look = useSlideLook();
  const t = useT();
  const [draft, setDraft] = useState<NewItem & { id?: string }>(() => item ?? newItem(kind!));
  const update = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }) as typeof draft);

  const valid =
    draft.kind === "text"
      ? !!(draft.title?.trim() || draft.body.trim())
      : draft.kind === "scripture"
        ? !!draft.text.trim()
        : draft.kind === "announcements"
          ? draft.entries.some((e) => e.title.trim())
          : draft.kind === "servicestart"
          ? draft.groups.length > 0
          : draft.kind === "spotlight"
          ? draft.blocks.some((b) => b.title.trim() || b.text.trim() || b.imageId)
          : draft.kind === "offering"
          ? !!(draft.title.trim() || draft.message.trim())
          : draft.kind === "contact"
          ? Object.values(draft.channels).some((v) => v?.trim())
          : draft.kind === "communion" || draft.kind === "baptism"
          ? !!(draft.title.trim() || draft.text.trim() || draft.picture?.mediaId)
          : draft.kind === "image" || draft.kind === "video"
          ? !!draft.mediaId
          : true;

  const save = () => {
    if (!valid) return;
    if (onSave) {
      const { id: _id, ...data } = draft as NewItem & { id?: string };
      onSave(data as NewItem);
    } else if (item) state.updateItem({ ...draft, id: item.id } as PlaylistItem);
    else state.addItem(draft);
    onClose();
  };

  // Live preview of the slides this item makes.
  const previewItem = { ...draft, id: "preview" } as PlaylistItem;
  const previews = buildPlaylistSlides({ ...playlist, items: [previewItem] }, [], {
    maxLines: 8,
    themeIdFor: (i) => resolveThemeId({ item: i, playlist, church: state.church }, state.themes),
  }).slides;
  const [page, setPage] = useState(0);
  // The group or block open in the form is the one the preview holds on.
  const [focus, setFocus] = useState<string | null>(null);
  const shown = Math.min(page, Math.max(previews.length - 1, 0));
  const preview = previews[shown] && focus ? { ...previews[shown], focus } : previews[shown];
  const { theme, logo } = look(preview);
  const title = item ? t("editor.editTitle", { kind: kindName(draft.kind) }) : t("editor.newTitle", { kind: kindName(draft.kind) });

  return (
    <Modal
      title={title}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button className="btn btn-primary" onClick={save} disabled={!valid}>
            {saveLabel ?? (item ? t("common.save") : t("editor.addToPlaylist"))}
          </button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          {draft.kind === "announcements" && <AnnouncementsForm draft={draft} update={update} />}
          {draft.kind === "servicestart" && <ServiceStartForm draft={draft} update={update} onFocus={setFocus} />}
          {draft.kind === "spotlight" && <SpotlightForm draft={draft} update={update} onFocus={setFocus} />}
          {draft.kind === "offering" && <OfferingForm draft={draft} update={update} />}
          {draft.kind === "contact" && <ContactForm draft={draft} update={update} />}
          {(draft.kind === "communion" || draft.kind === "baptism") && <OrdinanceForm draft={draft} update={update} isNew={!item} />}

          {draft.kind === "scripture" && (
            <>
              <div className="grid grid-cols-[1fr_8rem] gap-2">
                <Field label={t("scripture.reference")}>
                  <input
                    className="field"
                    value={draft.reference}
                    onChange={(e) => update({ reference: e.target.value })}
                    placeholder={t("scripture.referencePlaceholder")}
                    autoFocus
                  />
                </Field>
                <Field label={t("scripture.version")}>
                  <input className="field" value={draft.version ?? ""} onChange={(e) => update({ version: e.target.value })} placeholder={t("scripture.versionPlaceholder")} />
                </Field>
              </div>
              <Field label={t("scripture.title")}>
                <input className="field" value={draft.title ?? ""} onChange={(e) => update({ title: e.target.value })} placeholder={t("scripture.titlePlaceholder")} />
              </Field>
              <Field label={t("scripture.text")}>
                <textarea className="field h-48" value={draft.text} onChange={(e) => update({ text: e.target.value })} />
              </Field>
              <p className="text-xs text-ink-3">{t("scripture.hint")}</p>
              <PictureFields value={draft.picture} onChange={(picture) => update({ picture })} />
            </>
          )}

          {(draft.kind === "image" || draft.kind === "video") && (
            <>
              <Field label={draft.kind === "image" ? t("kind.image") : t("editor.videoLabel")}>
                <MediaPicker
                  accept={draft.kind}
                  mediaId={draft.mediaId || undefined}
                  name={draft.name}
                  onChange={(info) => update({ mediaId: info.id, name: info.name })}
                />
              </Field>
              <Field label={t("editor.fit")}>
                <select className="field" value={draft.fit} onChange={(e) => update({ fit: e.target.value as "contain" | "cover" })}>
                  <option value="contain">{t("editor.fitContain")}</option>
                  <option value="cover">{t("editor.fitCover")}</option>
                </select>
              </Field>
              {draft.kind === "image" && (
                <Field label={t("editor.caption")}>
                  <input className="field" value={draft.caption ?? ""} onChange={(e) => update({ caption: e.target.value })} />
                </Field>
              )}
              {draft.kind === "video" && (
                <div className="flex gap-5 text-sm text-ink">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={draft.loop} onChange={(e) => update({ loop: e.target.checked })} /> {t("editor.loop")}
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={draft.muted} onChange={(e) => update({ muted: e.target.checked })} /> {t("editor.muted")}
                  </label>
                </div>
              )}
            </>
          )}

          {draft.kind === "countdown" && (
            <>
              <Field label={t("editor.titleOptional")}>
                <input className="field" value={draft.title ?? ""} onChange={(e) => update({ title: e.target.value })} autoFocus />
              </Field>
              <CountdownFields value={draft.countdown} onChange={(countdown) => update({ countdown })} />
            </>
          )}

          {draft.kind === "blank" && (
            <p className="text-sm text-ink-2">{t("editor.blankHelp")}</p>
          )}

          <Field label={t("canvas.nameInOrder")}>
            <input
              className="field"
              value={draft.orderName ?? ""}
              onChange={(e) => update({ orderName: e.target.value || undefined })}
              placeholder={automaticName({ ...draft, id: "" } as PlaylistItem, undefined)}
            />
            <span className="mt-1 block text-xs text-ink-3">{t("playlist.renameHint")}</span>
          </Field>

          <Field label={t("editor.slideTheme")}>
            <ThemeSelect
              themes={state.themes}
              value={draft.themeId}
              onChange={(themeId) => update({ themeId })}
              inheritLabel={t("editor.samePlaylist")}
            />
          </Field>
        </div>

        <div className="md:sticky md:top-0 md:self-start">
          <div className="panel-title">
            {t("common.preview")} {previews.length > 1 && <span className="font-normal text-ink-3">{t("editor.slideOf", { n: shown + 1, total: previews.length })}</span>}
          </div>
          <div className="aspect-video overflow-hidden rounded-lg shadow-pop ring-1 ring-line">
            <SlideView slide={preview} theme={theme} logo={logo} />
          </div>
          {previews.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {previews.map((s, i) => (
                <button
                  key={s.key}
                  onClick={() => setPage(i)}
                  className={`aspect-video overflow-hidden rounded-md transition ${i === shown ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : "ring-1 ring-line hover:ring-line-strong"}`}
                  aria-label={t("editor.showSlide", { n: i + 1 })}
                >
                  <div className="pointer-events-none h-full w-full">
                    <SlideView slide={s} {...look(s)} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
