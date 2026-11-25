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
import { ANNOUNCEMENT_ICONS } from "../components/announcementIcons";
import { MediaPicker, Segmented, ThemeSelect } from "../components/ui";
import { FONT_NAMES } from "../lib/themes";
import type { CanvasElement, FontKey, Theme } from "../lib/types";

export type AlignTo = "left" | "center" | "right" | "top" | "middle" | "bottom" | "fill";

const NAMES: Record<CanvasElement["type"], string> = { text: "Text", image: "Picture", shape: "Shape", icon: "Icon" };

interface Props {
  el: CanvasElement | undefined;
  theme: Theme;
  themes: Theme[];
  themeId: string | undefined;
  onTheme: (id: string | undefined) => void;
  /** `key` groups quick changes (e.g. dragging a slider) into one undo step. */
  onChange: (changes: Partial<CanvasElement>, key?: string) => void;
  onLayer: (to: "front" | "back" | "forward" | "backward") => void;
  onAlign: (to: AlignTo) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onEditText: () => void;
}

/** Settings for the selected box, or for the whole slide when nothing is selected. */
export function CanvasInspector({ el, theme, themes, themeId, onTheme, onChange, onLayer, onAlign, onDuplicate, onDelete, onEditText }: Props) {
  if (!el)
    return (
      <div className="space-y-5 p-4">
        <h3 className="font-serif text-[17px] font-semibold text-ink">Slide</h3>
        <Row label="Background and text style">
          <ThemeSelect themes={themes} value={themeId} onChange={onTheme} inheritLabel="Same as the playlist" />
          <p className="mt-1.5 text-xs text-ink-3">The theme sets the background and the default font and colour of text.</p>
        </Row>
        <div className="rounded-lg bg-surface-2 p-3 text-sm text-ink-2">
          <p className="mb-2 font-bold text-ink">How it works</p>
          <ul className="space-y-1.5">
            <li>Add text, pictures, boxes and icons from the left.</li>
            <li>Drag to move, pull the corners to resize. Boxes snap to the centre, the edges and each other.</li>
            <li>Double-click text, or press Enter, to type in it.</li>
            <li>Arrow keys nudge, Delete removes, Ctrl+D duplicates, Ctrl+Z undoes.</li>
          </ul>
        </div>
      </div>
    );

  const set = (key: string) => (changes: Partial<CanvasElement>) => onChange(changes, key);

  return (
    <div className="space-y-5 p-4">
      <div className="flex items-center gap-1">
        <h3 className="mr-auto font-serif text-[17px] font-semibold text-ink">{NAMES[el.type]}</h3>
        <IconButton label="Duplicate (Ctrl+D)" onClick={onDuplicate}>
          <Copy size={15} />
        </IconButton>
        <IconButton label="Delete (Delete)" onClick={onDelete} danger>
          <Trash2 size={15} />
        </IconButton>
      </div>

      {el.type === "text" && (
        <>
          <Row label="Text">
            <textarea
              className="field h-24 resize-y text-sm"
              value={el.text}
              onChange={(e) => onChange({ text: e.target.value }, "text")}
              aria-label="Text"
            />
            <div className="mt-1 flex items-center justify-between text-xs text-ink-3">
              <span>**bold**, *italic*, - bullet, # heading</span>
              <button className="inline-flex items-center gap-1 text-accent-text hover:underline" onClick={onEditText}>
                <Pencil size={11} /> Type on the slide
              </button>
            </div>
          </Row>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <Row label="Font">
              <select className="field" value={el.font ?? ""} onChange={(e) => onChange({ font: (e.target.value || undefined) as FontKey | undefined })}>
                <option value="">Theme font ({FONT_NAMES[theme.text.font]})</option>
                {(Object.keys(FONT_NAMES) as FontKey[]).map((f) => (
                  <option key={f} value={f}>
                    {FONT_NAMES[f]}
                  </option>
                ))}
              </select>
            </Row>
            <div className="flex gap-1 pb-0.5">
              <Toggle label="Bold" on={el.bold} onClick={() => onChange({ bold: !el.bold })}>
                <Bold size={15} strokeWidth={2.6} />
              </Toggle>
              <Toggle label="Italic" on={el.italic} onClick={() => onChange({ italic: !el.italic })}>
                <Italic size={15} />
              </Toggle>
            </div>
          </div>
          <Slider label="Size" value={el.size} min={2} max={22} step={0.5} format={(v) => `${v}`} onChange={(size) => set("size")({ size })} />
          <div className="flex flex-wrap gap-3">
            <Segmented
              ariaLabel="Line up the text"
              value={el.align}
              onChange={(align) => onChange({ align })}
              options={[
                { value: "left", label: <AlignLeft size={15} />, title: "Left" },
                { value: "center", label: <AlignCenter size={15} />, title: "Centre" },
                { value: "right", label: <AlignRight size={15} />, title: "Right" },
              ]}
            />
            <Segmented
              ariaLabel="Text position in the box"
              value={el.valign}
              onChange={(valign) => onChange({ valign })}
              options={[
                { value: "top", label: "Top" },
                { value: "middle", label: "Middle" },
                { value: "bottom", label: "Bottom" },
              ]}
            />
          </div>
          <Row label="Colour">
            <div className="flex items-center gap-2">
              <ColorInput value={el.color ?? theme.text.color} onChange={(color) => set("color")({ color })} />
              <button
                className={`btn !h-8 !text-xs ${el.color === undefined ? "!border-accent !text-accent-text" : ""}`}
                onClick={() => onChange({ color: undefined })}
              >
                Theme colour
              </button>
              <label className="ml-auto flex items-center gap-1.5 text-sm text-ink">
                <input type="checkbox" checked={el.shadow ?? theme.text.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} /> Shadow
              </label>
            </div>
          </Row>
          <Row label="Box behind the text">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={!!el.fill}
                  onChange={(e) => onChange(e.target.checked ? { fill: "#000000", fillOpacity: 0.5, radius: el.radius ?? 2 } : { fill: undefined })}
                />{" "}
                Show
              </label>
              {el.fill && <ColorInput value={el.fill} onChange={(fill) => set("fill")({ fill })} />}
            </div>
            {el.fill && (
              <div className="mt-3 space-y-3">
                <Slider label="See-through" value={Math.round((1 - (el.fillOpacity ?? 1)) * 100)} min={0} max={95} format={(v) => `${v}%`} onChange={(v) => set("fillOpacity")({ fillOpacity: 1 - v / 100 })} />
                <Slider label="Rounded corners" value={el.radius ?? 0} min={0} max={10} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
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
          <Row label="Picture in the box">
            <Segmented
              ariaLabel="Picture fit"
              value={el.fit}
              onChange={(fit) => onChange({ fit })}
              options={[
                { value: "cover", label: "Fill the box" },
                { value: "contain", label: "Show all of it" },
              ]}
            />
          </Row>
          <Slider label="Rounded corners" value={el.radius} min={0} max={20} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
        </>
      )}

      {el.type === "shape" && (
        <>
          <Row label="Shape">
            <Segmented
              ariaLabel="Shape"
              value={el.shape}
              onChange={(shape) => onChange({ shape })}
              options={[
                { value: "rect", label: "Box" },
                { value: "ellipse", label: "Circle" },
              ]}
            />
          </Row>
          <Row label="Colour">
            <ColorInput value={el.fill} onChange={(fill) => set("fill")({ fill })} />
          </Row>
          {el.shape === "rect" && (
            <Slider label="Rounded corners" value={el.radius} min={0} max={20} step={0.5} format={(v) => `${v}`} onChange={(radius) => set("radius")({ radius })} />
          )}
        </>
      )}

      {el.type === "icon" && (
        <>
          <Row label="Icon">
            <div className="grid grid-cols-6 gap-1">
              {ANNOUNCEMENT_ICONS.map(({ id, icon: I, name }) => (
                <button
                  key={id}
                  title={name}
                  aria-label={name}
                  onClick={() => onChange({ icon: id })}
                  className={`flex h-8 items-center justify-center rounded-md ${el.icon === id ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-surface-3"}`}
                >
                  <I size={16} />
                </button>
              ))}
            </div>
          </Row>
          <Row label="Colours">
            <div className="flex items-center gap-3 text-sm text-ink">
              <span className="flex items-center gap-1.5">
                Icon <ColorInput value={el.color} onChange={(color) => set("color")({ color })} />
              </span>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={!!el.circle} onChange={(e) => onChange({ circle: e.target.checked ? "#e0a526" : undefined })} /> Circle
              </label>
              {el.circle && <ColorInput value={el.circle} onChange={(circle) => set("circle")({ circle })} />}
            </div>
          </Row>
        </>
      )}

      <Slider
        label="See-through"
        value={Math.round((1 - (el.opacity ?? 1)) * 100)}
        min={0}
        max={90}
        format={(v) => `${v}%`}
        onChange={(v) => set("opacity")({ opacity: 1 - v / 100 })}
      />

      <Row label="Place on the slide">
        <div className="grid grid-cols-7 gap-1">
          <IconButton label="Left" onClick={() => onAlign("left")}>
            <AlignStartVertical size={15} />
          </IconButton>
          <IconButton label="Centre" onClick={() => onAlign("center")}>
            <AlignCenterVertical size={15} />
          </IconButton>
          <IconButton label="Right" onClick={() => onAlign("right")}>
            <AlignEndVertical size={15} />
          </IconButton>
          <IconButton label="Top" onClick={() => onAlign("top")}>
            <AlignStartHorizontal size={15} />
          </IconButton>
          <IconButton label="Middle" onClick={() => onAlign("middle")}>
            <AlignCenterHorizontal size={15} />
          </IconButton>
          <IconButton label="Bottom" onClick={() => onAlign("bottom")}>
            <AlignEndHorizontal size={15} />
          </IconButton>
          <IconButton label="Fill the whole slide" onClick={() => onAlign("fill")}>
            <Maximize2 size={15} />
          </IconButton>
        </div>
      </Row>

      <Row label="In front or behind">
        <div className="grid grid-cols-4 gap-1">
          <IconButton label="Bring to front" onClick={() => onLayer("front")}>
            <BringToFront size={15} />
          </IconButton>
          <IconButton label="Forward one step" onClick={() => onLayer("forward")}>
            <ArrowUp size={15} />
          </IconButton>
          <IconButton label="Back one step" onClick={() => onLayer("backward")}>
            <ArrowDown size={15} />
          </IconButton>
          <IconButton label="Send to back" onClick={() => onLayer("back")}>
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
      aria-label="Colour"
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
