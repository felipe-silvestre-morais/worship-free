import { useT } from "../i18n/react";
import { Church, Circle, ImagePlus, LayoutTemplate, Redo2, Smile, Square, Type, Undo2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ANNOUNCEMENT_ICONS, iconName } from "../components/announcementIcons";
import { boxStyle, CanvasElementView, CanvasSlide, textBoxPadding, textBoxStyle } from "../components/CanvasSlide";
import { SlideView } from "../components/SlideView";
import {
  canvasText,
  imageBox,
  LAYOUTS,
  legacyToCanvas,
  moveLayer,
  newId,
  NO_GUIDES,
  resizeRect,
  SAFE_MARGIN,
  shapeBox,
  snapMove,
  textBox,
  withAlpha,
  type Guides,
  type Handle,
  type Rect,
} from "../lib/canvas";
import { getMediaUrl, putMedia } from "../lib/media";
import type { Look } from "../lib/richEdit";
import { findTheme, resolveThemeId } from "../lib/themes";
import type { AnnouncementIcon, CanvasElement, ResolvedSlide, TextSlideItem, Theme } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import { tk } from "../i18n/core";
import { CanvasInspector, type AlignTo } from "./CanvasInspector";
import { NO_LOOK, RichTextEditor, RichToolbar, type RichEditorHandle } from "./RichTextEditor";
import { logoSettings } from "./useSlideLook";

const BLANK: ResolvedSlide = { key: "canvas-bg", kind: "blank", label: "", lines: [] };

const HANDLES: { h: Handle; pos: string; cursor: string }[] = [
  { h: "nw", pos: "left-0 top-0", cursor: "nwse-resize" },
  { h: "n", pos: "left-1/2 top-0", cursor: "ns-resize" },
  { h: "ne", pos: "left-full top-0", cursor: "nesw-resize" },
  { h: "e", pos: "left-full top-1/2", cursor: "ew-resize" },
  { h: "se", pos: "left-full top-full", cursor: "nwse-resize" },
  { h: "s", pos: "left-1/2 top-full", cursor: "ns-resize" },
  { h: "sw", pos: "left-0 top-full", cursor: "nesw-resize" },
  { h: "w", pos: "left-0 top-1/2", cursor: "ew-resize" },
];

/** Picture size that keeps its proportions on a 16:9 slide: 40% wide, at most 70% tall. */
async function pictureSize(mediaId: string): Promise<{ w: number; h: number }> {
  const url = await getMediaUrl(mediaId);
  const aspect = await new Promise<number>((resolve) => {
    if (!url) return resolve(1.5);
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth / img.naturalHeight || 1.5);
    img.onerror = () => resolve(1.5);
    img.src = url;
  });
  let w = 40;
  let h = (w * 16) / 9 / aspect;
  if (h > 70) {
    h = 70;
    w = (h * aspect * 9) / 16;
  }
  return { w, h };
}

/**
 * A free-form slide editor, like a presentation app: add text, pictures, shapes and icons,
 * then drag, resize and layer them. Used for "text" slides.
 */
export function CanvasEditor({
  item,
  onClose,
  onSave,
  saveLabel,
}: {
  item?: TextSlideItem;
  onClose: () => void;
  /** Save somewhere other than the active playlist (the slides library, a template slot). */
  onSave?: (item: Omit<TextSlideItem, "id">) => void;
  saveLabel?: string;
}) {
  const state = useAppStore();
  const playlist = activePlaylist(state);
  const t = useT();
  const [name, setName] = useState(item?.title ?? "");
  const [themeId, setThemeId] = useState(item?.themeId);
  const [background, setBackground] = useState<string | undefined>(item?.canvas?.background);
  const [elements, setElements] = useState<CanvasElement[]>(
    () => item?.canvas?.elements ?? (item ? legacyToCanvas(item) : LAYOUTS[0].make()),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);
  const [menu, setMenu] = useState<"icon" | "layout" | null>(null);
  const [stageWidth, setStageWidth] = useState(800);

  // The look of the selected words, and the controls to change it, while typing on the slide.
  const [look, setLook] = useState<Look>(NO_LOOK);
  const richRef = useRef<RichEditorHandle>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const areaRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  const theme: Theme = findTheme(resolveThemeId({ item: { kind: "blank", id: "x", themeId }, playlist, church: state.church }, state.themes), state.themes);
  const logo = logoSettings(state.church);
  const selected = elements.find((e) => e.id === selectedId);
  const editingText = elements.find((e) => e.id === editingId && e.type === "text") as Extract<CanvasElement, { type: "text" }> | undefined;

  // --- History ----------------------------------------------------------------
  const past = useRef<CanvasElement[][]>([]);
  const future = useRef<CanvasElement[][]>([]);
  const lastKey = useRef<{ key: string; at: number } | undefined>(undefined);

  /** Change the elements and remember the old ones for undo. Changes with the same `key` within a second count as one step. */
  const change = (next: CanvasElement[] | ((els: CanvasElement[]) => CanvasElement[]), key?: string) => {
    const prev = elementsRef.current;
    const value = typeof next === "function" ? next(prev) : next;
    const now = Date.now();
    const merge = key && lastKey.current?.key === key && now - lastKey.current.at < 1000;
    if (!merge) {
      past.current.push(prev);
      if (past.current.length > 100) past.current.shift();
      future.current = [];
    }
    lastKey.current = key ? { key, at: now } : undefined;
    elementsRef.current = value;
    setElements(value);
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(elementsRef.current);
    lastKey.current = undefined;
    setElements(prev);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(elementsRef.current);
    lastKey.current = undefined;
    setElements(next);
  };

  const update = (id: string, changes: Partial<CanvasElement>, key?: string) =>
    change((els) => els.map((e) => (e.id === id ? ({ ...e, ...changes } as CanvasElement) : e)), key ? `${id}:${key}` : undefined);

  const add = (el: CanvasElement) => {
    change((els) => [...els, el]);
    setSelectedId(el.id);
    setMenu(null);
  };

  const remove = (id: string) => {
    change((els) => els.filter((e) => e.id !== id));
    setSelectedId(null);
    setEditingId(null);
  };

  const duplicate = (id: string) => {
    const el = elementsRef.current.find((e) => e.id === id);
    if (!el) return;
    add({ ...el, id: newId(), x: Math.min(el.x + 3, 100 - el.w), y: Math.min(el.y + 3, 100 - el.h) });
  };

  const alignTo = (id: string, to: AlignTo) => {
    const el = elementsRef.current.find((e) => e.id === id);
    if (!el) return;
    const pos: Partial<Rect> =
      to === "left"
        ? { x: SAFE_MARGIN }
        : to === "center"
          ? { x: 50 - el.w / 2 }
          : to === "right"
            ? { x: 100 - SAFE_MARGIN - el.w }
            : to === "top"
              ? { y: SAFE_MARGIN }
              : to === "middle"
                ? { y: 50 - el.h / 2 }
                : to === "bottom"
                  ? { y: 100 - SAFE_MARGIN - el.h }
                  : { x: 0, y: 0, w: 100, h: 100 };
    update(id, pos);
  };

  const addPicture = async (file: File, at?: { x: number; y: number }) => {
    if (!file.type.startsWith("image/")) return;
    const info = await putMedia(file);
    // An empty picture box that is selected gets the picture instead of a new box.
    const target = elementsRef.current.find((e) => e.id === selectedId && e.type === "image" && !e.mediaId);
    if (target) return update(target.id, { mediaId: info.id, name: info.name });
    const { w, h } = await pictureSize(info.id);
    const cx = at?.x ?? 50;
    const cy = at?.y ?? 50;
    add(imageBox({ mediaId: info.id, name: info.name, w, h, x: Math.max(0, Math.min(cx - w / 2, 100 - w)), y: Math.max(0, Math.min(cy - h / 2, 100 - h)) }));
  };

  /** Put the church logo (from Settings) on the slide, small and in the top right corner. */
  const addLogo = async () => {
    const id = state.church.logoMediaId;
    if (!id) return;
    const { w, h } = await pictureSize(id);
    const k = Math.min(1, 18 / w);
    add(imageBox({ mediaId: id, name: state.church.logoName, fit: "contain", w: w * k, h: h * k, x: 100 - w * k - 4, y: 5 }));
  };

  // --- Stage size: the largest 16:9 that fits the middle area ---------------------
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const fit = () => setStageWidth(Math.max(200, Math.min(area.clientWidth - 64, ((area.clientHeight - 64) * 16) / 9)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  // --- Dragging and resizing ------------------------------------------------------
  const startDrag = (e: ReactPointerEvent, id: string, handle?: Handle) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setMenu(null);
    setSelectedId(id);
    if (editingId === id && !handle) return; // clicking inside the box being typed in
    if (editingId && editingId !== id) setEditingId(null);
    const el = elementsRef.current.find((x) => x.id === id);
    const stage = stageRef.current;
    if (!el || !stage) return;

    const bounds = stage.getBoundingClientRect();
    const start: Rect = { x: el.x, y: el.y, w: el.w, h: el.h };
    const others: Rect[] = elementsRef.current.filter((x) => x.id !== id);
    const before = elementsRef.current;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 3) return;
      moved = true;
      const dx = ((ev.clientX - sx) / bounds.width) * 100;
      const dy = ((ev.clientY - sy) / bounds.height) * 100;
      const snap = !ev.altKey;
      let rect: Rect;
      let g: Guides;
      if (handle) {
        // Pictures and icons keep their shape unless Shift is held; other boxes the other way round.
        const keepAspect = el.type === "image" || el.type === "icon" ? !ev.shiftKey : ev.shiftKey;
        ({ rect, guides: g } = resizeRect(start, handle, dx, dy, { keepAspect, others: snap ? others : undefined }));
      } else {
        const moved = { ...start, x: start.x + dx, y: start.y + dy };
        const s = snap ? snapMove(moved, others) : { x: moved.x, y: moved.y, guides: NO_GUIDES };
        rect = { ...start, x: s.x, y: s.y };
        g = s.guides;
      }
      setGuides(g);
      const next = elementsRef.current.map((x) => (x.id === id ? ({ ...x, ...rect } as CanvasElement) : x));
      elementsRef.current = next;
      setElements(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setGuides(NO_GUIDES);
      if (moved) {
        past.current.push(before);
        future.current = [];
        lastKey.current = undefined;
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // --- Keyboard -------------------------------------------------------------------
  const clipboard = useRef<CanvasElement | null>(null);
  const save = () => {
    const draft: Omit<TextSlideItem, "id"> = {
      kind: "text",
      title: name.trim() || undefined,
      body: canvasText(elementsRef.current),
      canvas: { elements: elementsRef.current, background },
      themeId,
    };
    if (onSave) onSave(draft);
    else if (item) state.updateItem({ ...draft, id: item.id, hidden: item.hidden, libraryId: item.libraryId });
    else state.addItem(draft);
    onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const typing = !!target.closest?.("input, textarea, select, [contenteditable=true]");
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === "s") {
      e.preventDefault();
      save();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (menu) setMenu(null);
      else if (editingId) setEditingId(null);
      else setSelectedId(null);
      return;
    }
    if (typing) return;

    if (mod && (key === "z" || key === "y")) {
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && key === "v" && clipboard.current) {
      e.preventDefault();
      const copy = clipboard.current;
      add({ ...copy, id: newId(), x: Math.min(copy.x + 3, 100 - copy.w), y: Math.min(copy.y + 3, 100 - copy.h) });
      return;
    }
    if (!selected) return;
    if (mod && key === "c") clipboard.current = selected;
    else if (mod && key === "d") {
      e.preventDefault();
      duplicate(selected.id);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(selected.id);
    } else if (e.key === "Enter" && selected.type === "text") {
      e.preventDefault();
      setEditingId(selected.id);
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const step = e.shiftKey ? 5 : 0.5;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] ?? [0, 0];
      update(selected.id, { x: selected.x + d[0], y: selected.y + d[1] }, "nudge");
    }
  };
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyRef.current(e);
    // A picture pasted from the clipboard (e.g. a screenshot) is added to the slide.
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, [contenteditable=true]")) return;
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        void addPictureRef.current(file);
      }
    };
    window.addEventListener("keydown", handler, true);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", handler, true);
      window.removeEventListener("paste", onPaste);
    };
  }, []);
  const addPictureRef = useRef(addPicture);
  addPictureRef.current = addPicture;

  const stageHeight = (stageWidth * 9) / 16;

  return (
    <div className="fixed inset-0 z-50 flex bg-[#0b100e]/55 p-3 backdrop-blur-[2px]" role="dialog" aria-modal aria-label={item ? t("canvas.editSlide") : t("slides.new")}>
      <div className="flex min-h-0 w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        {/* Header */}
        <header className="flex items-center gap-3 border-b border-line px-4 py-2.5">
          <h2 className="heading shrink-0">{item ? t("canvas.editSlide") : t("slides.new")}</h2>
          <input
            className="field !h-8 min-w-0 max-w-72"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("canvas.nameInOrder")}
            aria-label={t("canvas.nameInOrder")}
          />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button className="btn btn-ghost btn-icon" onClick={undo} disabled={past.current.length === 0} title={t("canvas.undoTitle")} aria-label={t("common.undo")}>
              <Undo2 size={16} />
            </button>
            <button className="btn btn-ghost btn-icon" onClick={redo} disabled={future.current.length === 0} title={t("canvas.redoTitle")} aria-label={t("canvas.redo")}>
              <Redo2 size={16} />
            </button>
            <span className="mx-2 h-6 w-px bg-line" />
            <button className="btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button className="btn btn-primary" onClick={save} title={t("song.saveTitle")}>
              {saveLabel ?? (item ? t("canvas.saveSlide") : t("editor.addToPlaylist"))}
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[76px_minmax(0,1fr)_300px]">
          {/* Tools */}
          <nav className="relative flex flex-col items-center gap-1 border-r border-line bg-surface py-3" aria-label={t("canvas.addToSlide")}>
            <Tool label={t("canvas.text")} onClick={() => add(textBox())}>
              <Type size={20} />
            </Tool>
            <Tool label={t("canvas.picture")} onClick={() => fileRef.current?.click()}>
              <ImagePlus size={20} />
            </Tool>
            <Tool label={t("canvas.box")} onClick={() => add(shapeBox("rect"))}>
              <Square size={20} />
            </Tool>
            <Tool label={t("canvas.circle")} onClick={() => add(shapeBox("ellipse"))}>
              <Circle size={20} />
            </Tool>
            <Tool
              label={t("canvas.logo")}
              onClick={() => void addLogo()}
              disabled={!state.church.logoMediaId}
              title={state.church.logoMediaId ? undefined : t("canvas.logoMissing")}
            >
              <Church size={20} />
            </Tool>
            <Tool label={t("notices.icon")} active={menu === "icon"} onClick={() => setMenu(menu === "icon" ? null : "icon")}>
              <Smile size={20} />
            </Tool>
            <span className="my-1 h-px w-10 bg-line" />
            <Tool label={t("canvas.layouts")} active={menu === "layout"} onClick={() => setMenu(menu === "layout" ? null : "layout")}>
              <LayoutTemplate size={20} />
            </Tool>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void addPicture(file);
                e.target.value = "";
              }}
            />

            {menu === "icon" && (
              <Popover title={t("canvas.addIcon")} onClose={() => setMenu(null)}>
                <div className="grid grid-cols-6 gap-1">
                  {ANNOUNCEMENT_ICONS.map(({ id, icon: I }) => { const label = iconName(id); return (
                    <button
                      key={id}
                      className="flex h-10 items-center justify-center rounded-md text-ink-2 hover:bg-surface-3 hover:text-ink"
                      title={label}
                      aria-label={label}
                      onClick={() =>
                        add({ id: newId(), type: "icon", icon: id as AnnouncementIcon, color: "#ffffff", circle: "#e0a526", x: 45, y: 40, w: 10, h: (10 * 16) / 9 })
                      }
                    >
                      <I size={20} />
                    </button>
                  ); })}
                </div>
              </Popover>
            )}
            {menu === "layout" && (
              <Popover title={t("canvas.fromLayout")} onClose={() => setMenu(null)}>
                <p className="mb-2 text-xs text-ink-3">{t("canvas.layoutWarning")}</p>
                <div className="grid grid-cols-2 gap-2">
                  {LAYOUTS.map((l) => (
                    <LayoutButton
                      key={l.id}
                      name={tk(l.name)}
                      make={l.make}
                      theme={theme}
                      onPick={() => {
                        change(l.make());
                        setSelectedId(null);
                        setMenu(null);
                      }}
                    />
                  ))}
                </div>
              </Popover>
            )}
          </nav>

          {/* Stage */}
          <div
            ref={areaRef}
            className="relative flex min-h-0 min-w-0 flex-col items-center justify-center bg-surface-3"
            onPointerDown={() => {
              setSelectedId(null);
              setEditingId(null);
              setMenu(null);
            }}
          >
            <div
              ref={stageRef}
              className="relative shadow-pop ring-1 ring-black/15 select-none"
              style={{ width: stageWidth, height: stageHeight, containerType: "size" }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                const r = stageRef.current!.getBoundingClientRect();
                if (file) void addPicture(file, { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
              }}
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <SlideView slide={{ ...BLANK, canvasBackground: background }} theme={theme} logo={logo} />
              </div>

              {elements.map((el) => {
                const isSelected = el.id === selectedId;
                const isEditing = el.id === editingId && el.type === "text";
                return (
                  <div
                    key={el.id}
                    className={`group absolute ${isEditing ? "cursor-text" : "cursor-move"}`}
                    style={boxStyle(el)}
                    onPointerDown={(e) => startDrag(e, el.id)}
                    onDoubleClick={() => el.type === "text" && setEditingId(el.id)}
                  >
                    {isEditing && el.type === "text" ? (
                      <RichTextEditor
                        ref={richRef}
                        value={el.text}
                        valign={el.valign}
                        style={{
                          ...textBoxStyle(el, theme),
                          padding: textBoxPadding(el),
                          background: el.fill ? withAlpha(el.fill, el.fillOpacity ?? 1) : "rgba(0,0,0,0.15)",
                          borderRadius: el.radius ? `${el.radius}cqh` : undefined,
                          caretColor: el.color ?? theme.text.color,
                        }}
                        onChange={(text) => update(el.id, { text }, "text")}
                        onLook={setLook}
                        onDone={() => setEditingId(null)}
                        keepFocusIn={toolbarRef}
                        label={t("canvas.text")}
                      />
                    ) : (
                      <CanvasElementView el={el} theme={theme} placeholder />
                    )}

                    {/* Hover and selection outlines, and the resize handles */}
                    {!isSelected && (
                      <div className="pointer-events-none absolute inset-0 outline-1 outline-sky-400/0 group-hover:outline-sky-400/80" style={{ outlineStyle: "solid" }} />
                    )}
                    {isSelected && (
                      <div className="pointer-events-none absolute inset-0 outline-2 outline-sky-400" style={{ outlineStyle: "solid" }}>
                        {!isEditing &&
                          HANDLES.map(({ h, pos, cursor }) => (
                            <span
                              key={h}
                              className={`pointer-events-auto absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border-2 border-sky-400 bg-white ${pos}`}
                              style={{ cursor }}
                              onPointerDown={(e) => startDrag(e, el.id, h)}
                            />
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {guides.v.map((x) => (
                <div key={`v${x}`} className="pointer-events-none absolute top-0 bottom-0 w-px bg-pink-500" style={{ left: `${x}%` }} />
              ))}
              {guides.h.map((y) => (
                <div key={`h${y}`} className="pointer-events-none absolute right-0 left-0 h-px bg-pink-500" style={{ top: `${y}%` }} />
              ))}
            </div>

            {editingText && (
              <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center">
                <div className="pointer-events-auto">
                  <RichToolbar look={look} boxBold={editingText.bold} boxItalic={editingText.italic} onRun={(c) => richRef.current?.run(c)} toolbarRef={toolbarRef} />
                </div>
              </div>
            )}

            <p className="pointer-events-none absolute inset-x-2 bottom-2.5 flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-center text-xs text-ink-3">
              <span>{t("canvas.tipType")}</span>
              <span>{t("canvas.tipPicture")}</span>
              <span>{t("canvas.tipShift")}</span>
              <span>{t("canvas.tipAlt")}</span>
            </p>
          </div>

          {/* Inspector */}
          <aside className="scroll-quiet min-h-0 overflow-auto border-l border-line bg-surface">
            <CanvasInspector
              el={selected}
              theme={theme}
              themes={state.themes}
              themeId={themeId}
              onTheme={setThemeId}
              background={background}
              onBackground={setBackground}
              onChange={(changes, key) => selected && update(selected.id, changes, key)}
              onLayer={(to) => selected && change(moveLayer(elementsRef.current, selected.id, to))}
              onAlign={(to) => selected && alignTo(selected.id, to)}
              onDuplicate={() => selected && duplicate(selected.id)}
              onDelete={() => selected && remove(selected.id)}
              onEditText={() => selected && setEditingId(selected.id)}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}

function Tool({ label, onClick, active, disabled, title, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; title?: string; children: ReactNode }) {
  return (
    <button
      disabled={disabled}
      title={title}
      className={`flex disabled:opacity-40 disabled:hover:bg-transparent w-[4.5rem] flex-col items-center gap-1 rounded-lg px-0.5 py-2 text-center text-[11px] leading-tight break-words transition-colors ${
        active ? "bg-accent-soft text-accent-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
      }`}
      onClick={onClick}
    >
      {children}
      {label}
    </button>
  );
}

function Popover({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <div className="absolute top-2 left-[80px] z-20 w-80 rounded-xl border border-line bg-surface p-3 shadow-pop" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mb-2 flex items-center">
        <span className="text-sm font-bold text-ink">{title}</span>
        <button className="btn btn-ghost btn-icon ml-auto !h-7 !w-7" onClick={onClose} aria-label={t("common.close")}>
          <X size={15} />
        </button>
      </div>
      {children}
    </div>
  );
}

function LayoutButton({ name, make, theme, onPick }: { name: string; make: () => CanvasElement[]; theme: Theme; onPick: () => void }) {
  const [elements] = useState(make);
  return (
    <button className="group text-left" onClick={onPick}>
      <div className="relative aspect-video overflow-hidden rounded-md ring-1 ring-line group-hover:ring-2 group-hover:ring-accent" style={{ containerType: "size" }}>
        <div className="absolute inset-0">
          <SlideView slide={BLANK} theme={theme} />
        </div>
        <div className="pointer-events-none absolute inset-0">
          <CanvasSlidePreview elements={elements} theme={theme} />
        </div>
      </div>
      <span className="mt-1 block text-xs text-ink-2">{name}</span>
    </button>
  );
}

/** Like CanvasSlide, but empty picture boxes show as placeholders. */
function CanvasSlidePreview({ elements, theme }: { elements: CanvasElement[]; theme: Theme }) {
  if (elements.every((e) => e.type !== "image")) return <CanvasSlide elements={elements} theme={theme} />;
  return (
    <div className="absolute inset-0">
      {elements.map((el) => (
        <div key={el.id} className="absolute" style={boxStyle(el)}>
          <CanvasElementView el={el} theme={theme} placeholder />
        </div>
      ))}
    </div>
  );
}
