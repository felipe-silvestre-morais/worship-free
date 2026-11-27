import { ArrowLeft, ArrowRight, Check, ListChecks, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tk } from "../../i18n/core";
import { useT } from "../../i18n/react";
import { Checklist, KeysLegend, KindsGallery, ToolsLegend } from "./extras";
import { CHAPTERS, chapterStart, STEPS, stepsIn, type TourStep } from "./steps";
import { useTour } from "./tourStore";

type Rect = { left: number; top: number; width: number; height: number };
type Placement = NonNullable<TourStep["placement"]>;

/** Space kept around the lit-up element, and between it and the card. */
const PAD = 8;
const GAP = 18;
const MARGIN = 16;

/** The on-screen box of the element a step points at, kept up to date while it moves or resizes. */
function useTargetRect(target: string | undefined, step: number): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);
  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }
    let frame = 0;
    let scrolled = false;
    let last = "";
    const tick = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
      const box = el?.getBoundingClientRect();
      if (el && box && box.width > 0 && box.height > 0) {
        if (!scrolled) {
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
          scrolled = true;
        }
        const key = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)}`;
        if (key !== last) {
          last = key;
          setRect({ left: box.left, top: box.top, width: box.width, height: box.height });
        }
      } else if (last !== "") {
        last = "";
        setRect(null);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [target, step]);
  return rect;
}

const OPPOSITE: Record<Placement, Placement> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/** Where the card goes: beside the lit-up box on the preferred side if it fits, else the other sides. */
function placeCard(box: Rect | null, size: { w: number; h: number }, preferred: Placement | undefined, vw: number, vh: number) {
  const centre = { left: Math.max(MARGIN, (vw - size.w) / 2), top: Math.max(MARGIN, (vh - size.h) / 2) };
  if (!box) return centre;
  const clampX = (x: number) => Math.min(Math.max(x, MARGIN), Math.max(MARGIN, vw - MARGIN - size.w));
  const clampY = (y: number) => Math.min(Math.max(y, MARGIN), Math.max(MARGIN, vh - MARGIN - size.h));
  const at = (p: Placement) => {
    switch (p) {
      case "bottom":
        return { left: clampX(box.left + box.width / 2 - size.w / 2), top: box.top + box.height + GAP };
      case "top":
        return { left: clampX(box.left + box.width / 2 - size.w / 2), top: box.top - GAP - size.h };
      case "right":
        return { left: box.left + box.width + GAP, top: clampY(box.top + box.height / 2 - size.h / 2) };
      case "left":
        return { left: box.left - GAP - size.w, top: clampY(box.top + box.height / 2 - size.h / 2) };
    }
  };
  const first = preferred ?? "bottom";
  const order: Placement[] = [first, OPPOSITE[first], "bottom", "top", "right", "left"];
  for (const p of order) {
    const pos = at(p);
    if (pos.left >= MARGIN && pos.top >= MARGIN && pos.left + size.w <= vw - MARGIN && pos.top + size.h <= vh - MARGIN) return pos;
  }
  // Nothing fits beside it (a very large box): sit on top of it, in the middle.
  return { left: clampX(box.left + box.width / 2 - size.w / 2), top: clampY(box.top + box.height / 2 - size.h / 2) };
}

/** The guided tour: the screen dims, the part being explained lights up, and a card explains it. */
export function TourOverlay() {
  const active = useTour((s) => s.active);
  return active ? createPortal(<TourLayer />, document.body) : null;
}

function TourLayer() {
  const { index, reached, menu, next, back, close, goTo, toggleMenu } = useTour();
  const t = useT();
  const step = STEPS[index];
  const chapterIndex = CHAPTERS.findIndex((c) => c.id === step.chapter);
  const chapter = CHAPTERS[chapterIndex];
  const last = index === STEPS.length - 1;

  const rect = useTargetRect(step.target, index);
  const box: Rect | null = rect
    ? { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null;

  // Measure the card, then place it.
  const cardRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 420, h: 300 });
  const [measured, setMeasured] = useState(false);
  const [moving, setMoving] = useState(false);
  const [view, setView] = useState({ w: window.innerWidth, h: window.innerHeight });
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    setMeasured(true);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    const onResize = () => setView({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);
  // Glide between steps, but never from the corner on the very first one.
  useEffect(() => {
    if (!measured) return;
    const frame = requestAnimationFrame(() => setMoving(true));
    return () => cancelAnimationFrame(frame);
  }, [measured]);

  const pos = placeCard(step.hero ? null : box, size, step.placement, view.w, view.h);

  // Keys belong to the tour while it is open, so the arrow keys don't also move the slides behind it.
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopImmediatePropagation();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopImmediatePropagation();
        back();
      } else if (e.key !== "Tab" && e.key !== "Enter" && e.key !== " ") {
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, close]);
  useEffect(() => primary.current?.focus({ preventScroll: true }), [index, menu]);

  const progress = index / (STEPS.length - 1);
  const wide = step.extra === "kinds";

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal aria-label={t("tour.label")} data-no-nav>
      {/* Catches every click, so the tour is only steered with its own buttons. */}
      <div className="absolute inset-0" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} />

      {/* The lit-up window: its huge shadow is the dimming around it. */}
      <div
        className={`wf-tour-spot pointer-events-none absolute rounded-xl ${moving ? "wf-tour-glide" : ""}`}
        style={{
          left: box && !step.hero ? box.left : view.w / 2,
          top: box && !step.hero ? box.top : view.h / 2,
          width: box && !step.hero ? box.width : 0,
          height: box && !step.hero ? box.height : 0,
        }}
      >
        <span className="wf-tour-ring absolute inset-0 rounded-[inherit]" />
      </div>

      <div
        ref={cardRef}
        className={`wf-tour-card absolute overflow-hidden rounded-2xl border border-line bg-surface shadow-pop ${moving ? "wf-tour-glide" : ""}`}
        style={{
          left: pos.left,
          top: pos.top,
          width: step.hero ? "min(92vw, 30rem)" : wide ? "min(92vw, 36rem)" : "min(92vw, 25rem)",
          visibility: measured ? "visible" : "hidden",
        }}
      >
        <div className="h-1 bg-surface-3" aria-hidden>
          <div className="h-full rounded-r-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(progress, 0.03) * 100}%` }} />
        </div>

        <div key={index} className="wf-tour-step px-5 pt-4 pb-4">
          {step.hero ? (
            <Hero step={step} />
          ) : menu ? (
            <ChapterMenu reached={reached} onPick={(i) => goTo(i)} />
          ) : (
            <>
              <div className="mb-2 flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <step.icon size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-bold tracking-wide text-accent-text uppercase">
                    {chapter ? tk(chapter.title) : ""}
                  </div>
                  <div className="text-[11px] text-ink-3">{t("tour.chapterOf", { n: chapterIndex + 1, total: CHAPTERS.length })}</div>
                </div>
              </div>
              <h2 className="font-serif text-[21px] leading-tight font-semibold text-ink">{tk(step.title)}</h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{tk(step.text)}</p>
              {step.extra === "tools" && <ToolsLegend />}
              {step.extra === "keys" && <KeysLegend />}
              {step.extra === "kinds" && <KindsGallery />}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-line bg-surface-2 px-4 py-3">
          {step.hero ? (
            <>
              {index === 0 ? (
                <button className="btn h-9 px-3 text-ink-2" onClick={close}>
                  {t("tour.welcome.skip")}
                </button>
              ) : (
                <button className="btn h-9 px-3" onClick={back}>
                  <ArrowLeft size={15} /> {t("tour.back")}
                </button>
              )}
              <button ref={primary} className="btn btn-primary ml-auto h-9 px-4" onClick={last ? close : next}>
                {last ? (
                  <>
                    <Check size={15} /> {t("tour.done.finish")}
                  </>
                ) : (
                  <>
                    {t("tour.welcome.go")} <ArrowRight size={15} />
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost btn-icon" onClick={close} title={t("tour.skip")} aria-label={t("tour.skip")}>
                <X size={16} />
              </button>
              <button
                className={`btn btn-ghost btn-icon ${menu ? "!bg-accent-soft !text-accent-text" : ""}`}
                onClick={() => toggleMenu()}
                title={t("tour.chapters")}
                aria-label={t("tour.chapters")}
                aria-expanded={menu}
              >
                <ListChecks size={16} />
              </button>
              <span className="mx-auto text-xs text-ink-3 tabular-nums">{t("tour.progress", { n: index, total: STEPS.length - 2 })}</span>
              <button className="btn h-9 px-3" onClick={back}>
                <ArrowLeft size={15} /> <span className="sr-only">{t("tour.back")}</span>
              </button>
              <button ref={primary} className="btn btn-primary h-9 px-4" onClick={next}>
                {t("tour.next")} <ArrowRight size={15} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The welcome and the last step: bigger, in the middle of the screen. */
function Hero({ step }: { step: TourStep }) {
  const t = useT();
  const welcome = step.id === "welcome";
  return (
    <div className="px-2 pt-3 pb-2 text-center">
      <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center">
        <span className="wf-tour-halo absolute inset-0 rounded-full bg-accent/25" aria-hidden />
        {welcome ? (
          <img src="./icon-96.png" alt="" width={64} height={64} className="relative h-16 w-16" draggable={false} />
        ) : (
          <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
            <step.icon size={30} />
          </span>
        )}
      </div>
      <h2 className="font-serif text-[27px] leading-tight font-semibold text-ink">{tk(step.title)}</h2>
      <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-ink-2">{tk(step.text)}</p>
      {welcome ? (
        <p className="mt-3 text-xs text-ink-3">{t("tour.welcome.hint")}</p>
      ) : (
        <>
          <Checklist />
          <p className="mt-4 text-xs text-ink-3">{t("tour.done.again")}</p>
        </>
      )}
    </div>
  );
}

/** The list of chapters, to jump to any of them. */
function ChapterMenu({ reached, onPick }: { reached: number; onPick: (index: number) => void }) {
  const t = useT();
  const current = useTour((s) => s.index);
  return (
    <div>
      <h2 className="mb-2 font-serif text-[19px] font-semibold text-ink">{t("tour.chapters")}</h2>
      <ol className="space-y-1">
        {CHAPTERS.map((c, i) => {
          const start = chapterStart(c.id);
          const here = STEPS[current].chapter === c.id;
          const done = reached >= start + stepsIn(c.id);
          return (
            <li key={c.id}>
              <button
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2 ${here ? "bg-accent-soft" : ""}`}
                onClick={() => onPick(start)}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${done ? "bg-accent text-accent-ink" : "bg-surface-3 text-ink-2"}`}
                >
                  {done ? <Check size={15} /> : <c.icon size={15} />}
                </span>
                <span className="min-w-0 flex-1 text-sm font-bold text-ink">
                  {i + 1}. {tk(c.title)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
