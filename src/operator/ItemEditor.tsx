import { useState } from "react";
import { SlideView } from "../components/SlideView";
import { Field, MediaPicker, Modal, Segmented, ThemeSelect } from "../components/ui";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import { DEFAULT_TEXT_LAYOUT, type CountdownConfig, type PlaylistItem, type TextSlideItem } from "../lib/types";
import { activePlaylist, useAppStore, type NewItem } from "./appStore";
import { AnnouncementsForm, newEntry } from "./AnnouncementsForm";
import { CanvasEditor } from "./CanvasEditor";
import { useSlideLook } from "./useSlideLook";

export type EditableKind = Exclude<PlaylistItem["kind"], "song" | "section" | "placeholder">;

export const KIND_NAMES: Record<PlaylistItem["kind"], string> = {
  song: "Song",
  text: "Text",
  scripture: "Scripture",
  image: "Image",
  video: "Video",
  countdown: "Countdown",
  announcements: "Announcements",
  blank: "Blank",
  section: "Section",
  placeholder: "Empty slot",
};

const DEFAULT_COUNTDOWN: CountdownConfig = { mode: "duration", seconds: 300, until: "10:30", endText: "" };

export function newItem(kind: EditableKind): NewItem {
  switch (kind) {
    case "text":
      return { kind, title: "", body: "", layout: { ...DEFAULT_TEXT_LAYOUT } };
    case "scripture":
      return { kind, reference: "", version: "", text: "" };
    case "image":
      return { kind, mediaId: "", fit: "contain", caption: "" };
    case "video":
      return { kind, mediaId: "", fit: "contain", loop: false, muted: false };
    case "countdown":
      return { kind, title: "Service starts in", countdown: { ...DEFAULT_COUNTDOWN } };
    case "announcements":
      return { kind, heading: "This week", entries: [newEntry()], layout: "together", accent: "#e0a526" };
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
  const [draft, setDraft] = useState<NewItem & { id?: string }>(() => item ?? newItem(kind!));
  const update = (changes: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...changes }) as typeof draft);

  const valid =
    draft.kind === "text"
      ? !!(draft.title?.trim() || draft.body.trim())
      : draft.kind === "scripture"
        ? !!draft.text.trim()
        : draft.kind === "announcements"
          ? draft.entries.some((e) => e.title.trim())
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
  const shown = Math.min(page, Math.max(previews.length - 1, 0));
  const preview = previews[shown];
  const { theme, logo } = look(preview);
  const title =
    draft.kind === "announcements" ? `${item ? "Edit" : "New"} announcements` : `${item ? "Edit" : "New"} ${KIND_NAMES[draft.kind].toLowerCase()} slide`;

  return (
    <Modal
      title={title}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={!valid}>
            {saveLabel ?? (item ? "Save" : "Add to playlist")}
          </button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          {draft.kind === "announcements" && <AnnouncementsForm draft={draft} update={update} />}

          {draft.kind === "scripture" && (
            <>
              <div className="grid grid-cols-[1fr_8rem] gap-2">
                <Field label="Reference">
                  <input
                    className="field"
                    value={draft.reference}
                    onChange={(e) => update({ reference: e.target.value })}
                    placeholder="John 3:16-17"
                    autoFocus
                  />
                </Field>
                <Field label="Version">
                  <input className="field" value={draft.version ?? ""} onChange={(e) => update({ version: e.target.value })} placeholder="KJV" />
                </Field>
              </div>
              <Field label="Verse text (a blank line starts a new slide)">
                <textarea className="field h-48" value={draft.text} onChange={(e) => update({ text: e.target.value })} />
              </Field>
              <p className="text-xs text-ink-3">
                Paste the passage from your Bible app. Long passages are split into several slides automatically.
              </p>
            </>
          )}

          {(draft.kind === "image" || draft.kind === "video") && (
            <>
              <Field label={draft.kind === "image" ? "Image" : "Video (MP4 / WebM work best)"}>
                <MediaPicker
                  accept={draft.kind}
                  mediaId={draft.mediaId || undefined}
                  name={draft.name}
                  onChange={(info) => update({ mediaId: info.id, name: info.name })}
                />
              </Field>
              <Field label="Fit">
                <select className="field" value={draft.fit} onChange={(e) => update({ fit: e.target.value as "contain" | "cover" })}>
                  <option value="contain">Show all of it (may leave black bars)</option>
                  <option value="cover">Fill the screen (may crop the edges)</option>
                </select>
              </Field>
              {draft.kind === "image" && (
                <Field label="Caption (optional)">
                  <input className="field" value={draft.caption ?? ""} onChange={(e) => update({ caption: e.target.value })} />
                </Field>
              )}
              {draft.kind === "video" && (
                <div className="flex gap-5 text-sm text-ink">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={draft.loop} onChange={(e) => update({ loop: e.target.checked })} /> Loop
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={draft.muted} onChange={(e) => update({ muted: e.target.checked })} /> No sound
                  </label>
                </div>
              )}
            </>
          )}

          {draft.kind === "countdown" && (
            <>
              <Field label="Title (optional)">
                <input className="field" value={draft.title ?? ""} onChange={(e) => update({ title: e.target.value })} autoFocus />
              </Field>
              <div>
                <span className="mb-1.5 block text-[13px] font-bold text-ink-2">Count down</span>
                <Segmented
                  ariaLabel="Count down"
                  value={draft.countdown.mode}
                  onChange={(mode) => update({ countdown: { ...draft.countdown, mode } })}
                  options={[
                    { value: "duration", label: "For some minutes", title: "Starts when the slide is shown" },
                    { value: "until", label: "Until a time of day" },
                  ]}
                />
              </div>
              {draft.countdown.mode === "duration" ? (
                <Field label="Minutes">
                  <input
                    className="field"
                    type="number"
                    min={0.5}
                    max={180}
                    step={0.5}
                    value={draft.countdown.seconds / 60}
                    onChange={(e) =>
                      update({ countdown: { ...draft.countdown, seconds: Math.round(Number(e.target.value) * 60) || 0 } })
                    }
                  />
                </Field>
              ) : (
                <Field label="Time">
                  <input
                    className="field"
                    type="time"
                    value={draft.countdown.until}
                    onChange={(e) => update({ countdown: { ...draft.countdown, until: e.target.value } })}
                  />
                </Field>
              )}
              <Field label="Text when finished (optional, e.g. “Welcome!”)">
                <input
                  className="field"
                  value={draft.countdown.endText ?? ""}
                  onChange={(e) => update({ countdown: { ...draft.countdown, endText: e.target.value } })}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={draft.countdown.advance !== false}
                  onChange={(e) => update({ countdown: { ...draft.countdown, advance: e.target.checked } })}
                />
                Go to the next slide when it finishes (while presenting)
              </label>
            </>
          )}

          {draft.kind === "blank" && (
            <p className="text-sm text-ink-2">A blank slide shows only the background. Useful between songs or during prayer.</p>
          )}

          <Field label="Theme for this slide">
            <ThemeSelect
              themes={state.themes}
              value={draft.themeId}
              onChange={(themeId) => update({ themeId })}
              inheritLabel="Same as the playlist"
            />
          </Field>
        </div>

        <div className="md:sticky md:top-0 md:self-start">
          <div className="panel-title">
            Preview {previews.length > 1 && <span className="font-normal text-ink-3">slide {shown + 1} of {previews.length}</span>}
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
                  aria-label={`Show slide ${i + 1}`}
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
