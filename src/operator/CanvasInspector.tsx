import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  Bold,
  BringToFront,
  Copy,
  Italic,
  Maximize2,
  Pencil,
  SendToBack,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { ANNOUNCEMENT_ICONS, iconName } from "../components/announcementIcons";
import { MediaPicker, Segmented, ThemeSelect } from "../components/ui";
import { fontName, FONTS } from "../lib/themes";
import { t, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";
import type { CanvasElement, FontKey, Theme } from "../lib/types";

export type AlignTo = "left" | "center" | "right" | "top" | "middle" | "bottom" | "fill";

const NAMES = { text: "canvas.text", image: "canvas.picture", shape: "inspector.shape", icon: "notices.icon" } as const satisfies Record<CanvasElement["type"], MessageKey>;

interface Props {
  el: CanvasElement | undefined;
  theme: Theme;
  themes: Theme[];
  themeId: string | undefined;
  onTheme: (id: string | undefined) => void;
  /** Solid colour behind the whole slide; undefined = the theme's background. */
  background: string | undefined;
  onBackground: (colour: string | undefined) => void;
  /** `key` groups quick changes (e.g. dragging a slider) into one undo step. */
  onChange: (changes: Partial<CanvasElement>, key?: string) => void;
  onLayer: (to: "front" | "back" | "forward" | "backward") => void;
  onAlign: (to: AlignTo) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onEditText: () => void;
}

/** Settings for the selected box, or for the whole slide when nothing is selected. */
export function CanvasInspector({ el, theme, themes, themeId, onTheme, background, onBackground, onChange, onLayer, onAlign, onDuplicate, onDelete, onEditText }: Props) {
  useT();
  if (!el)
    return (
      <div className="space-y-5 p-4">
        <h3 className="font-serif text-[17px] font-semibold text-ink">{t("inspector.slide")}</h3>
        <Row label={t("inspector.backgroundStyle")}>
          <ThemeSelect themes={themes} value={themeId} onChange={onTheme} inheritLabel={t("editor.samePlaylist")} />
          <p className="mt-1.5 text-xs text-ink-3">{t("inspector.themeHelp")}</p>
        </Row>
        <Row label={t("inspector.backgroundColour")}>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm text-ink">
              <input
                type="checkbox"
                checked={background !== undefined}
                onChange={(e) => onBackground(e.target.checked ? (/^#[0-9a-f]{6}$/i.test(theme.background.color) ? theme.background.color : "#000000") : undefined)}
              />{" "}
              {t("inspector.ownColour")}
            </label>
            {background !== undefined && <ColorInput value={background} onChange={onBackground} />}
          </div>
        </Row>
        <div className="rounded-lg bg-surface-2 p-3 text-sm text-ink-2">
          <p className="mb-2 font-bold text-ink">{t("inspector.howItWorks")}</p>
          <ul className="space-y-1.5">
            <li>{t("inspector.how1")}</li>
            <li>{t("inspector.how2")}</li>
            <li>{t("inspector.how3")}</li>
            <li>{t("inspector.how4")}</li>
          </ul>
        </div>
      </div>
    );

  const set = (key: string) => (changes: Partial<CanvasElement>) => onChange(changes, key);

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center gap-1">
        <h3 className="mr-auto font-serif text-[17px] font-semibold text-ink">{t(NAMES[el.type])}</h3>
        <IconButton label={t("inspector.duplicate")} onClick={onDuplicate}>
          <Copy size={15} />
        </IconButton>
        <IconButton label={t("inspector.delete")} onClick={onDelete} danger>
          <Trash2 size={15} />
        </IconButton>
      </div>

      {el.type === "text" && (
        <>
          <Row label={t("canvas.text")}>
            <textarea
              className="field h-24 resize-y text-sm"
              value={el.text}
              onChange={(e) => onChange({ text: e.target.value }, "text")}
              aria-label={t("canvas.text")}
            />
            <div className="mt-1 flex items-center justify-between text-xs text-ink-3">
              <span>{t("inspector.formatting")}</span>
              <button className="inline-flex items-center gap-1 text-accent-text hover:underline" onClick={onEditText}>
                <Pencil size={11} /> {t("inspector.typeOnSlide")}
              </button>
            </div>
          </Row>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Row label={t("common.font")}>
              <select className="field" value={el.font ?? ""} onChange={(e) => onChange({ font: (e.target.value || undefined) as FontKey | undefined })}>
                <option value="">{t("inspector.themeFont", { font: fontName(theme.text.font) })}</option>
                {FONTS.map((f) => (
                  <option key={f} value={f}>
                    {fontName(f)}
                  </option>
                ))}
              </select>
            </Row>
            <div className="flex gap-1 pb-0.5">
              <Toggle label={t("inspector.bold")} on={el.bold} onClick={() => onChange({ bold: !el.bold })}>
                <Bold size={15} strokeWidth={2.6} />
              </Toggle>
              <Toggle label={t("inspector.italic")} on={el.italic} onClick={() => onChange({ italic: !el.italic })}>
                <Italic size={15} />
              </Toggle>
            </div>
          </div>
          <Slider label={t("inspector.size")} value={el.size} min={2} max={22} step={0.5} format={(v) => `${v}`} onChange={(size) => set("size")({ size })} />
          <div className="flex flex-wrap gap-3">
            <Segmented
              ariaLabel={t("inspector.lineUp")}
              value={el.align}
              onChange={(align) => onChange({ align })}
              options={[
                { value: "left", label: <AlignLeft size={15} />, title: t("common.left") },
                { value: "center", label: <AlignCenter size={15} />, title: t("common.centre") },
                { value: "right", label: <AlignRight size={15} />, title: t("inspector.right") },
              ]}
            />
            <Segmented
              ariaLabel={t("inspector.textPosition")}
              value={el.valign}
              onChange={(valign) => onChange({ valign })}
              options={[
                { value: "top", label: t("inspector.top") },
                { value: "middle", label: t("inspector.middle") },
                { value: "bottom", label: t("inspector.bottom") },
              ]}
            />
          </div>
          <Row label={t("common.colour")}>
            <div className="flex items-center gap-2">
              <ColorInput value={el.color ?? theme.text.color} onChange={(color) => set("color")({ color })} />
              <button
                className={`btn !h-8 !text-xs ${el.color === undefined ? "!border-accent !text-accent-text" : ""}`}
                onClick={() => onChange({ color: undefined })}
              >
                {t("inspector.themeColour")}
              </button>
              <label className="ml-auto flex items-center gap-1.5 text-sm text-ink">
                <input type="checkbox" checked={el.shadow ?? theme.text.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} /> {t("inspector.shadow")}
              </label>
            </div>
          </Row>
          <Row label={t("inspector.boxBehind")}>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={!!el.fill}
                  onChange={(e) => onChange(e.target.checked ? { fill: "#000000", fillOpacity: 0.5, radius: el.radius ?? 2 } : { fill: undefined })}
                />{" "}
                {t("notices.show")}
              </label>
              {el.fill && <ColorInput value={el.fill} onChange={(fill) => set("fill")({ fill })} />}
            </div>
            {el.fill && (
              <div className="mt-3 space-y-3">
                <Slider label={t("inspector.seeThrough")} value={Math.round((1 - (el.fillOpacity ?? 1)) * 100)} min={0} max={95} format={(v) => `${v}%`} onChange={(v) => set("fillOpacity")({ fillOpacity: 1 - v / 100 })} />
                <Slider label={t("inspector.rounded")} value={el.radius ?? 0} min={0} max={10} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
              </div>
            )}
          </Row>
        </>
      )}

      {el.type === "image" && (
        <>
          <MediaPicker
            accept="image"
            mediaId={el.mediaId || undefined}
            name={el.name}
            onChange={(info) => onChange({ mediaId: info.id, name: info.name })}
          />
          <Row label={t("inspector.pictureInBox")}>
            <Segmented
              ariaLabel={t("inspector.pictureFit")}
              value={el.fit}
              onChange={(fit) => onChange({ fit })}
              options={[
                { value: "cover", label: t("inspector.fillBox") },
                { value: "contain", label: t("inspector.showAll") },
              ]}
            />
          </Row>
          <Slider label={t("inspector.rounded")} value={el.radius} min={0} max={20} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
        </>
      )}

      {el.type === "shape" && (
        <>
          <Row label={t("inspector.shape")}>
            <Segmented
              ariaLabel={t("inspector.shape")}
              value={el.shape}
              onChange={(shape) => onChange({ shape })}
              options={[
                { value: "rect", label: t("canvas.box") },
                { value: "ellipse", label: t("canvas.circle") },
              ]}
            />
          </Row>
          <Row label={t("common.colour")}>
            <ColorInput value={el.fill} onChange={(fill) => set("fill")({ fill })} />
          </Row>
          {el.shape === "rect" && (
            <Slider label={t("inspector.rounded")} value={el.radius} min={0} max={20} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
          )}
        </>
      )}

      {el.type === "icon" && (
        <>
          <Row label={t("notices.icon")}>
            <div className="grid grid-cols-6 gap-1">
              {ANNOUNCEMENT_ICONS.map(({ id, icon: I }) => { const name = iconName(id); return (
                <button
                  key={id}
                  title={name}
                  aria-label={name}
                  onClick={() => onChange({ icon: id })}
                  className={`flex h-8 items-center justify-center rounded-md ${el.icon === id ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-3"}`}
                >
                  <I size={16} />
                </button>
              ); })}
            </div>
          </Row>
          <Row label={t("inspector.colours")}>
            <div className="flex items-center gap-3 text-sm text-ink">
              <span className="flex items-center gap-1.5">
                {t("notices.icon")} <ColorInput value={el.color} onChange={(color) => set("color")({ color })} />
              </span>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={!!el.circle} onChange={(e) => onChange({ circle: e.target.checked ? "#e0a526" : undefined })} /> {t("canvas.circle")}
              </label>
              {el.circle && <ColorInput value={el.circle} onChange={(circle) => set("circle")({ circle })} />}
            </div>
          </Row>
        </>
      )}

      <Slider
        label={t("inspector.seeThrough")}
        value={Math.round((1 - (el.opacity ?? 1)) * 100)}
        min={0}
        max={90}
        format={(v) => `${v}%`}
        onChange={(v) => set("opacity")({ opacity: 1 - v / 100 })}
      />

      <Row label={t("inspector.place")}>
        <div className="grid grid-cols-7 gap-1">
          <IconButton label={t("common.left")} onClick={() => onAlign("left")}>
            <AlignStartVertical size={15} />
          </IconButton>
          <IconButton label={t("common.centre")} onClick={() => onAlign("center")}>
            <AlignCenterVertical size={15} />
          </IconButton>
          <IconButton label={t("inspector.right")} onClick={() => onAlign("right")}>
            <AlignEndVertical size={15} />
          </IconButton>
          <IconButton label={t("inspector.top")} onClick={() => onAlign("top")}>
            <AlignStartHorizontal size={15} />
          </IconButton>
          <IconButton label={t("inspector.middle")} onClick={() => onAlign("middle")}>
            <AlignCenterHorizontal size={15} />
          </IconButton>
          <IconButton label={t("inspector.bottom")} onClick={() => onAlign("bottom")}>
            <AlignEndHorizontal size={15} />
          </IconButton>
          <IconButton label={t("inspector.fillSlide")} onClick={() => onAlign("fill")}>
            <Maximize2 size={15} />
          </IconButton>
        </div>
      </Row>

      <Row label={t("inspector.layer")}>
        <div className="grid grid-cols-4 gap-1">
          <IconButton label={t("inspector.front")} onClick={() => onLayer("front")}>
            <BringToFront size={15} />
          </IconButton>
          <IconButton label={t("inspector.forward")} onClick={() => onLayer("forward")}>
            <ArrowUp size={15} />
          </IconButton>
          <IconButton label={t("inspector.backward")} onClick={() => onLayer("backward")}>
            <ArrowDown size={15} />
          </IconButton>
          <IconButton label={t("inspector.back")} onClick={() => onLayer("back")}>
            <SendToBack size={15} />
          </IconButton>
        </div>
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{label}</span>
      {children}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex text-[13px] font-bold text-ink-2">
        {label}
        <span className="ml-auto font-normal text-ink-3 tabular-nums">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-accent" />
    </label>
  );
}

function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="color"
      value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff"}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-11 shrink-0 cursor-pointer rounded-md border border-line bg-surface p-0.5"
      aria-label={t("common.colour")}
    />
  );
}

function IconButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button className={`btn btn-ghost btn-icon ${danger ? "hover:!text-danger" : ""}`} onClick={onClick} title={label} aria-label={label}>
      {children}
    </button>
  );
}

function Toggle({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      className={`btn btn-icon ${on ? "!border-accent !bg-accent-soft !text-accent-text" : ""}`}
      onClick={onClick}
      aria-pressed={on}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}
