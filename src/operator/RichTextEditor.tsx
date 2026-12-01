// The typing box on a text slide. Words can be selected and given their own look (bold, italic,
// underline, colour, size, font), like in Google Slides; the rest of the text keeps the box's look.
//
// The page element is only a view: the text is read back into runs (lib/richText.ts) after each
// change, and formatting is done on those runs (lib/richEdit.ts) and drawn again. That keeps what
// is saved identical whatever the browser does to the page, and makes undo our own.

import { Baseline, Bold, ChevronDown, Italic, Minus, Plus, RemoveFormatting, Type, Underline } from "lucide-react";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from "react";
import { spanLook } from "../components/RichSlides";
import { useT } from "../i18n/react";
import { applyStyle, insertAt, lengthOf, lookOf, styleBefore, tidy, type Look, type StylePatch } from "../lib/richEdit";
import { spansToText, textToSpans, type Span, type SpanStyle } from "../lib/richText";
import { FONTS, fontName } from "../lib/themes";
import type { FontKey } from "../lib/types";

export type RichCommand = { toggle: "bold" | "italic" | "underline" } | { patch: StylePatch } | { clear: true };

export interface RichEditorHandle {
  run: (command: RichCommand) => void;
}

interface Selection {
  start: number;
  end: number;
}

interface Snapshot extends Selection {
  text: string;
}

const NO_LOOK: Look = { bold: false, italic: false, underline: false, color: undefined, size: undefined, font: undefined };
const CLEAR: StylePatch = { bold: null, italic: null, underline: null, color: null, size: null, font: null };

// --- Page <-> character positions ("\n" counts as one) ---------------------------------------

const lengthOfNode = (n: Node): number => {
  if (n.nodeType === Node.TEXT_NODE) return (n as Text).data.length;
  if (n.nodeName === "BR") return 1;
  let total = 0;
  n.childNodes.forEach((c) => (total += lengthOfNode(c)));
  return total;
};

function pointToIndex(root: Node, node: Node, offset: number): number {
  let index = 0;
  const walk = (n: Node): boolean => {
    if (n === node) {
      if (n.nodeType === Node.TEXT_NODE) index += offset;
      else for (let i = 0; i < offset; i++) index += lengthOfNode(n.childNodes[i]);
      return true;
    }
    if (n.nodeType === Node.TEXT_NODE) index += (n as Text).data.length;
    else if (n.nodeName === "BR") index += 1;
    else for (const c of Array.from(n.childNodes)) if (walk(c)) return true;
    return false;
  };
  walk(root);
  return index;
}

function indexToPoint(root: Node, target: number): [Node, number] {
  let left = target;
  let found: [Node, number] | undefined;
  const walk = (n: Node) => {
    if (found) return;
    if (n.nodeType === Node.TEXT_NODE) {
      const len = (n as Text).data.length;
      if (left <= len) found = [n, left];
      else left -= len;
    } else if (n.nodeName === "BR") {
      const parent = n.parentNode!;
      const at = Array.prototype.indexOf.call(parent.childNodes, n);
      if (left === 0) found = [parent, at];
      else left -= 1;
    } else n.childNodes.forEach(walk);
  };
  walk(root);
  return found ?? [root, root.childNodes.length];
}

// --- Model <-> page ----------------------------------------------------------------------------

function draw(root: HTMLElement, spans: Span[]) {
  root.replaceChildren();
  const add = (node: Node) => root.appendChild(node);
  for (const s of spans) {
    const { text, ...look } = s;
    text.split(/(\n)/).forEach((piece) => {
      if (piece === "") return;
      if (piece === "\n") return void add(document.createElement("br"));
      const el = document.createElement("span");
      el.dataset.look = JSON.stringify(look);
      Object.assign(el.style, spanLook(look));
      el.textContent = piece;
      add(el);
    });
  }
  // A last empty line needs something to stand on.
  if (spans.length > 0 && spans[spans.length - 1].text.endsWith("\n")) add(document.createElement("br"));
}

/** The runs in the page now. Tolerates what a browser may have made while typing or pasting. */
function read(root: HTMLElement): Span[] {
  const out: Span[] = [];
  const walk = (n: Node, look: SpanStyle, first: { value: boolean }) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const text = (n as Text).data.replace(/​/g, "");
      if (text) out.push({ text, ...look });
      first.value = false;
      return;
    }
    const el = n as HTMLElement;
    if (el.nodeName === "BR") {
      out.push({ text: "\n" });
      first.value = false;
      return;
    }
    let next = look;
    if (el.dataset?.look) {
      try {
        next = { ...look, ...(JSON.parse(el.dataset.look) as SpanStyle) };
      } catch {
        /* keep the look we had */
      }
    } else if (/^(B|STRONG)$/.test(el.nodeName)) next = { ...look, bold: true };
    else if (/^(I|EM)$/.test(el.nodeName)) next = { ...look, italic: true };
    else if (el.nodeName === "U") next = { ...look, underline: true };
    // A block the browser made for a new line.
    if (/^(DIV|P)$/.test(el.nodeName) && !first.value) out.push({ text: "\n" });
    el.childNodes.forEach((c) => walk(c, next, first));
  };
  walk(root, {}, { value: true });
  // The browser keeps one spare line break at the very end.
  if (out.length > 0 && out[out.length - 1].text === "\n") out.pop();
  return tidy(out);
}

/** What the toolbar shows once a look chosen before typing is counted. */
function withPending(look: Look, pending: StylePatch | undefined): Look {
  if (!pending) return look;
  const out = { ...look };
  for (const k of ["bold", "italic", "underline"] as const) if (k in pending) out[k] = !!pending[k];
  for (const k of ["color", "size", "font"] as const) if (k in pending) (out as Record<string, unknown>)[k] = pending[k] ?? undefined;
  return out;
}

interface Props {
  /** The text, in the format of lib/richText.ts. */
  value: string;
  /** How the box draws its text. */
  style: CSSProperties;
  valign: "top" | "middle" | "bottom";
  onChange: (text: string) => void;
  /** The look at the cursor or of the selection, for the toolbar. */
  onLook: (look: Look) => void;
  /** Leave the typing box. */
  onDone: () => void;
  /** Focus moving inside this (the toolbar) doesn't leave the typing box. */
  keepFocusIn?: RefObject<HTMLElement | null>;
  label: string;
  ref?: Ref<RichEditorHandle>;
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;

export function RichTextEditor({ value, style, valign, onChange, onLook, onDone, keepFocusIn, label, ref }: Props) {
  const root = useRef<HTMLDivElement>(null);
  /** The text we last gave to onChange (or got), to tell a change from outside from our own. */
  const known = useRef<string | null>(null);
  const selection = useRef<Selection>({ start: 0, end: 0 });
  /** A look picked with nothing selected, for the next letter typed. */
  const pending = useRef<{ patch: StylePatch; at: number } | undefined>(undefined);
  const history = useRef<{ past: Snapshot[]; future: Snapshot[]; last: Snapshot; at: number; kind: string }>({
    past: [],
    future: [],
    last: { text: value, start: 0, end: 0 },
    at: 0,
    kind: "",
  });
  const callbacks = useRef({ onChange, onLook, onDone });
  callbacks.current = { onChange, onLook, onDone };

  const currentSelection = (): Selection | undefined => {
    const el = root.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return undefined;
    const max = lengthOf(read(el));
    const a = Math.min(max, pointToIndex(el, sel.anchorNode!, sel.anchorOffset));
    const b = Math.min(max, pointToIndex(el, sel.focusNode!, sel.focusOffset));
    return { start: Math.min(a, b), end: Math.max(a, b) };
  };

  const place = (start: number, end = start) => {
    const el = root.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const range = document.createRange();
    range.setStart(...indexToPoint(el, start));
    range.setEnd(...indexToPoint(el, end));
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    selection.current = { start, end };
  };

  const tellLook = (spans: Span[]) => {
    const { start, end } = selection.current;
    callbacks.current.onLook(withPending(lookOf(spans, start, end), pending.current?.patch));
  };

  /** Remember a change for undo: typing in one go counts as one step. */
  const record = (kind: "type" | "cmd") => {
    const h = history.current;
    const now = Date.now();
    if (kind === "cmd" || h.kind !== kind || now - h.at > 800) {
      h.past.push(h.last);
      if (h.past.length > 100) h.past.shift();
      h.future = [];
    }
    h.at = now;
    h.kind = kind;
    const text = spansToText(read(root.current!));
    h.last = { text, ...selection.current };
  };

  /** Show these runs, put the selection back, and pass the text on. */
  const commit = (spans: Span[], start: number, end = start) => {
    draw(root.current!, spans);
    const text = spansToText(spans);
    known.current = text;
    callbacks.current.onChange(text);
    place(start, end);
    tellLook(spans);
  };

  const run = (command: RichCommand) => {
    const el = root.current;
    if (!el) return;
    const spans = read(el);
    const { start, end } = currentSelection() ?? selection.current;
    const look = lookOf(spans, start, end);
    const patch: StylePatch =
      "toggle" in command ? { [command.toggle]: look[command.toggle] ? null : true } : "patch" in command ? command.patch : CLEAR;
    if (start === end) {
      // Nothing selected: the look applies to what is typed next.
      pending.current = { patch: { ...(pending.current?.patch ?? {}), ...patch }, at: start };
      place(start);
      tellLook(spans);
      return;
    }
    record("cmd");
    commit(applyStyle(spans, start, end, patch), start, end);
    history.current.last = { text: spansToText(read(el)), start, end };
  };
  useImperativeHandle(ref, () => ({ run }));

  const restoreFrom = (snap: Snapshot) => {
    const spans = textToSpans(snap.text);
    commit(spans, snap.start, snap.end);
    history.current.last = snap;
    history.current.kind = "undo";
  };
  const undo = () => {
    const h = history.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push({ ...h.last, ...selection.current });
    restoreFrom(prev);
  };
  const redo = () => {
    const h = history.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(h.last);
    restoreFrom(next);
  };

  // Show the text, and select it all so typing replaces it (as the old typing box did).
  useLayoutEffect(() => {
    const el = root.current!;
    const spans = textToSpans(value);
    draw(el, spans);
    known.current = value;
    const end = lengthOf(spans);
    place(0, end);
    history.current.last = { text: value, start: 0, end };
    tellLook(spans);
    // Only once, when the box opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The text changed somewhere else (the panel on the right): show it.
  useEffect(() => {
    const el = root.current;
    if (!el || value === known.current) return;
    const spans = textToSpans(value);
    const at = Math.min(lengthOf(spans), selection.current.end);
    draw(el, spans);
    known.current = value;
    history.current.last = { text: value, start: at, end: at };
  }, [value]);

  // Keep track of the selection for the toolbar, which can take focus from the page.
  useEffect(() => {
    const onSelect = () => {
      const now = currentSelection();
      if (!now || !root.current) return;
      selection.current = now;
      if (pending.current && pending.current.at !== now.start) pending.current = undefined;
      tellLook(read(root.current));
    };
    document.addEventListener("selectionchange", onSelect);
    return () => document.removeEventListener("selectionchange", onSelect);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A look chosen with nothing selected is given to the next letter typed. (React's own
  // onBeforeInput doesn't say what kind of input it is, so this listens to the browser's.)
  useEffect(() => {
    const el = root.current!;
    const onBeforeInput = (ev: InputEvent) => {
      const wanted = pending.current;
      if (!wanted || ev.inputType !== "insertText" || !ev.data) return;
      ev.preventDefault();
      const spans = read(el);
      const at = currentSelection()?.start ?? wanted.at;
      const look: SpanStyle = { ...styleBefore(spans, at) };
      const { text: _text, ...styled } = applyStyle([{ text: "x", ...look }], 0, 1, wanted.patch)[0];
      pending.current = undefined;
      record("cmd");
      commit(insertAt(spans, at, ev.data, styled), at + ev.data.length);
      history.current.last = { text: spansToText(read(el)), ...selection.current };
    };
    el.addEventListener("beforeinput", onBeforeInput);
    return () => el.removeEventListener("beforeinput", onBeforeInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typed = () => {
    const el = root.current!;
    const spans = read(el);
    const text = spansToText(spans);
    const now = currentSelection();
    if (now) selection.current = now;
    record("type");
    known.current = text;
    callbacks.current.onChange(text);
    tellLook(spans);
  };

  const insertPlain = (text: string) => {
    text.split(/\r?\n/).forEach((line, i) => {
      if (i > 0) document.execCommand("insertLineBreak");
      if (line) document.execCommand("insertText", false, line);
    });
  };

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden" style={{ justifyContent: JUSTIFY[valign], ...style }} onMouseDown={(e) => {
      // Clicking the empty part of the box (above or below the text) still puts the cursor in it.
      if (e.target === e.currentTarget) {
        e.preventDefault();
        place(lengthOf(read(root.current!)));
      }
    }}>
      <div
        ref={root}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        aria-label={label}
        spellCheck={false}
        className="w-full outline-none"
        style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", minHeight: "1.2em" }}
        onInput={typed}
        onBlur={(e) => {
          const to = e.relatedTarget as Node | null;
          if (to && keepFocusIn?.current?.contains(to)) return;
          callbacks.current.onDone();
        }}
        onKeyDown={(e) => {
          const mod = e.ctrlKey || e.metaKey;
          const key = e.key.toLowerCase();
          if (e.key === "Enter") {
            e.preventDefault();
            document.execCommand("insertLineBreak");
          } else if (mod && (key === "b" || key === "i" || key === "u")) {
            e.preventDefault();
            run({ toggle: key === "b" ? "bold" : key === "i" ? "italic" : "underline" });
          } else if (mod && key === "z") {
            e.preventDefault();
            if (e.shiftKey) redo();
            else undo();
          } else if (mod && key === "y") {
            e.preventDefault();
            redo();
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          insertPlain(e.clipboardData.getData("text/plain"));
        }}
        onDrop={(e) => e.preventDefault()}
      />
    </div>
  );
}

// --- Toolbar -----------------------------------------------------------------------------------

const SWATCHES = ["#ffffff", "#000000", "#ef4444", "#f97316", "#facc15", "#22c55e", "#38bdf8", "#6366f1", "#d946ef", "#e0a526"];
/** Sizes as multiples of the box's size, for the larger / smaller buttons. */
const SIZES = [0.5, 0.65, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];

const nextSize = (current: number, direction: 1 | -1): number => {
  if (direction > 0) return SIZES.find((s) => s > current + 0.001) ?? SIZES[SIZES.length - 1];
  return [...SIZES].reverse().find((s) => s < current - 0.001) ?? SIZES[0];
};

function Btn({ on, label, onClick, disabled, children }: { on?: boolean; label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-60 ${
        on ? "!bg-accent-soft !text-accent-text" : ""
      }`}
    >
      {children}
    </button>
  );
}

/** Buttons for the look of the selected words. Never takes focus from the typing box. */
export function RichToolbar({
  look,
  boxBold,
  boxItalic,
  onRun,
  toolbarRef,
}: {
  look: Look;
  /** The whole box is already bold / italic (set in the panel), so a word can't be more so. */
  boxBold: boolean;
  boxItalic: boolean;
  onRun: (command: RichCommand) => void;
  toolbarRef: RefObject<HTMLDivElement | null>;
}) {
  const t = useT();
  const [open, setOpen] = useState<"color" | "font" | null>(null);
  const size = look.size === "mixed" ? undefined : (look.size ?? 1);

  const colour = look.color === "mixed" ? undefined : look.color;

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={t("rich.toolbar")}
      className="relative flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-pop"
      onPointerDown={(e) => e.stopPropagation()}
      // Clicking a button must not take the selection away from the words.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
      }}
    >
      <Btn on={look.bold || boxBold} disabled={boxBold} label={`${t("inspector.bold")} (Ctrl+B)`} onClick={() => onRun({ toggle: "bold" })}>
        <Bold size={15} strokeWidth={2.6} />
      </Btn>
      <Btn on={look.italic || boxItalic} disabled={boxItalic} label={`${t("inspector.italic")} (Ctrl+I)`} onClick={() => onRun({ toggle: "italic" })}>
        <Italic size={15} />
      </Btn>
      <Btn on={look.underline} label={`${t("rich.underline")} (Ctrl+U)`} onClick={() => onRun({ toggle: "underline" })}>
        <Underline size={15} />
      </Btn>
      <span className="mx-1 h-5 w-px bg-line" />
      <Btn label={t("rich.smaller")} onClick={() => onRun({ patch: { size: nextSize(size ?? 1, -1) } })}>
        <Minus size={14} />
      </Btn>
      <span className="w-11 text-center text-xs font-bold text-ink-2 tabular-nums" title={t("rich.size")}>
        {look.size === "mixed" ? "–" : `${Math.round((look.size ?? 1) * 100)}%`}
      </span>
      <Btn label={t("rich.bigger")} onClick={() => onRun({ patch: { size: nextSize(size ?? 1, 1) } })}>
        <Plus size={14} />
      </Btn>
      <span className="mx-1 h-5 w-px bg-line" />
      <div className="relative">
        <Btn on={open === "color"} label={t("rich.color")} onClick={() => setOpen(open === "color" ? null : "color")}>
          <span className="flex flex-col items-center">
            <Baseline size={15} />
            <span className="-mt-0.5 h-[3px] w-4 rounded-full border border-line" style={{ background: colour ?? "transparent" }} />
          </span>
          <ChevronDown size={11} />
        </Btn>
        {open === "color" && (
          <div className="absolute top-full left-0 z-30 mt-1 w-48 rounded-xl border border-line bg-surface p-2 shadow-pop">
            <div className="grid grid-cols-5 gap-1.5">
              {SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  title={c}
                  className={`h-7 rounded-md border ${colour === c ? "border-accent ring-2 ring-accent" : "border-line"}`}
                  style={{ background: c }}
                  onClick={() => {
                    onRun({ patch: { color: c } });
                    setOpen(null);
                  }}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                aria-label={t("rich.color")}
                className="h-7 w-9 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0"
                value={colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : "#ffffff"}
                onChange={(e) => onRun({ patch: { color: e.target.value } })}
              />
              <button
                type="button"
                className="btn !h-7 min-w-0 flex-1 !px-2 !text-xs"
                onClick={() => {
                  onRun({ patch: { color: null } });
                  setOpen(null);
                }}
              >
                {t("rich.boxDefault")}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="relative">
        <Btn on={open === "font"} label={t("common.font")} onClick={() => setOpen(open === "font" ? null : "font")}>
          <Type size={15} />
          <ChevronDown size={11} />
        </Btn>
        {open === "font" && (
          <div className="absolute top-full left-0 z-30 mt-1 w-44 rounded-xl border border-line bg-surface p-1 shadow-pop">
            {(["", ...FONTS] as const).map((f) => (
              <button
                key={f || "box"}
                type="button"
                className={`block w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-surface-3 ${
                  (f || undefined) === (look.font === "mixed" ? "mixed" : look.font) ? "font-bold text-accent-text" : "text-ink"
                }`}
                onClick={() => {
                  onRun({ patch: { font: f === "" ? null : (f as FontKey) } });
                  setOpen(null);
                }}
              >
                {f === "" ? t("rich.boxDefault") : fontName(f)}
              </button>
            ))}
          </div>
        )}
      </div>
      <span className="mx-1 h-5 w-px bg-line" />
      <Btn label={t("rich.clear")} onClick={() => onRun({ clear: true })}>
        <RemoveFormatting size={15} />
      </Btn>
    </div>
  );
}

export { NO_LOOK };
