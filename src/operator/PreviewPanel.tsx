import { ChevronLeft, ChevronRight, Church, Snowflake, Square, SunMedium } from "lucide-react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { useStore } from "zustand";
import { SlideView } from "../components/SlideView";
import { presenter, type ScreenMode } from "../lib/presenter";
import type { ResolvedSlide } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import { MusicControls } from "./MusicControls";
import { musicPlayer } from "./musicPlayer";
import { describe } from "./PlaylistPanel";
import { useSlideLook } from "./useSlideLook";
import type { MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";

const SCREEN_NOTE = {
  black: "stage.black",
  white: "stage.white",
  logo: "stage.logo",
} as const satisfies Record<Exclude<ScreenMode, "normal">, MessageKey>;

/**
 * The stage: what is on the screen now, what comes next, the screen controls, and every slide
 * as a thumbnail. Always dark, like the projector it previews.
 */
export function PreviewPanel() {
  const { slides, itemStarts, index, screen, shownAt, frozen } = useStore(presenter);
  const look = useSlideLook();
  const t = useT();
  const gridRef = useRef<HTMLDivElement>(null);
  const current = slides[index];
  const next = slides[index + 1];

  // Keep the current slide visible in the thumbnails.
  useEffect(() => {
    const list = gridRef.current;
    const button = list?.querySelector(`[data-index="${index}"]`);
    if (!list || !button) return;
    // Only the list moves (scrollIntoView would move the panel too, and the buttons with it).
    const [box, area] = [button.getBoundingClientRect(), list.getBoundingClientRect()];
    if (box.top < area.top || box.height > area.height) list.scrollTop += box.top - area.top;
    else if (box.bottom > area.bottom) list.scrollTop += box.bottom - area.bottom;
  }, [index]);

  const p = () => presenter.getState();
  const playlist = useAppStore(activePlaylist);
  const songs = useAppStore((s) => s.songs);
  const itemTitle = (slide: ResolvedSlide) => {
    const item = playlist.items.find((i) => i.id === slide.key.split(":")[0]);
    if (!item) return slide.title ?? slide.label;
    return describe(item, item.kind === "song" ? songs.find((s) => s.id === item.songId) : undefined);
  };
  const currentItem = current && playlist.items.find((i) => i.id === current.key.split(":")[0]);
  const currentSong = currentItem?.kind === "song" ? songs.find((s) => s.id === currentItem.songId) : undefined;
  const withMusic = currentItem?.kind === "song" && currentSong?.music ? { item: currentItem, song: currentSong } : undefined;
  const groups = groupByItem(slides, itemStarts, itemTitle);

  return (
    <section className="stage-scroll flex min-h-0 flex-col overflow-y-auto bg-stage text-stage-ink" data-tour="preview">
      <div className="px-4 pt-4">
        <div className="mb-2 flex h-6 items-center gap-2">
          <h2 className="font-serif text-[17px] font-semibold">{t("stage.onScreen")}</h2>
          {slides.length > 0 && (
            <span className="text-sm text-stage-ink-2 tabular-nums">
              {t("stage.position", { n: index + 1, total: slides.length })}
            </span>
          )}
          <div className="ml-auto flex gap-1.5">
            {screen !== "normal" && <Badge tone="live">{t(SCREEN_NOTE[screen])}</Badge>}
            {frozen && (
              <Badge tone="frozen">
                <Snowflake size={12} /> {t("stage.frozen")}
              </Badge>
            )}
          </div>
        </div>

        {/* With the music player below, the slide is smaller so the buttons and slide list still fit. */}
        <div
          className={`mx-auto aspect-video w-full overflow-hidden rounded-lg ring-1 transition-shadow ${withMusic ? "max-w-[calc(24vh*16/9)]" : ""} ${
            frozen ? "ring-2 ring-sky-400/70" : screen !== "normal" ? "ring-2 ring-live/70" : "ring-stage-line"
          }`}
        >
          <LiveSlide slide={current} screen={screen} shownAt={shownAt} {...look(current)} />
        </div>
        {current && (
          <div className="mt-1.5 truncate text-[13px] text-stage-ink-2">
            {current.title && !current.label.includes(current.title) ? `${current.title}, ${current.label}` : current.label}
          </div>
        )}

        <div className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
          <div>
            <div className="mb-1 text-[13px] text-stage-ink-2">{t("stage.next")}</div>
            <div className="aspect-video overflow-hidden rounded-md opacity-90 ring-1 ring-stage-line">
              {next ? (
                <SlideView slide={next} {...look(next)} />
              ) : (
                <div className="flex h-full items-center justify-center bg-black text-xs text-stage-ink-2">{t("stage.end")}</div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-[22px]" data-tour="screen-controls">
            <div className="grid min-h-14 flex-1 grid-cols-2 gap-2">
              <button className="btn-stage !h-auto text-base" onClick={() => p().prevSlide()} disabled={index === 0} title={t("stage.backTitle")}>
                <ChevronLeft size={20} /> {t("stage.back")}
              </button>
              <button
                className="btn-stage !h-auto text-base !border-accent !bg-accent font-bold !text-accent-ink hover:!bg-accent-hover"
                onClick={() => p().nextSlide()}
                disabled={index >= slides.length - 1}
                title={t("stage.nextTitle")}
              >
                {t("stage.next")} <ChevronRight size={20} />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t("stage.screen")}>
              <ScreenButton label={t("stage.blackButton")} hotkey="B" active={screen === "black"} onClick={() => p().toggleScreen("black")}>
                <Square size={14} fill="currentColor" />
              </ScreenButton>
              <ScreenButton label={t("stage.whiteButton")} hotkey="W" active={screen === "white"} onClick={() => p().toggleScreen("white")}>
                <SunMedium size={15} />
              </ScreenButton>
              <ScreenButton label={t("stage.logoButton")} hotkey="L" active={screen === "logo"} onClick={() => p().toggleScreen("logo")}>
                <Church size={15} />
              </ScreenButton>
              <ScreenButton label={t("stage.freezeButton")} hotkey="F" active={frozen} onClick={() => p().toggleFreeze()} tone="frozen">
                <Snowflake size={15} />
              </ScreenButton>
            </div>
          </div>
        </div>
        {withMusic && <MusicControls key={withMusic.item.id} {...withMusic} />}
      </div>

      <div ref={gridRef} className={`stage-scroll mt-4 flex-1 overflow-auto ${withMusic ? "min-h-32" : "min-h-0"} border-t border-stage-line px-4 pt-3 pb-4`}>
        {slides.length === 0 && (
          <div className="py-10 text-center text-sm text-stage-ink-2">{t("stage.empty")}</div>
        )}
        {groups.map((group) => (
          <div key={group.start} className="mb-4">
            <div className="mb-1.5 truncate text-[13px] font-bold text-stage-ink-2">{group.title}</div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2">
              {group.slides.map(({ slide, i }) => (
                <button
                  key={slide.key}
                  data-index={i}
                  onClick={() => p().goTo(i)}
                  className={`group text-left`}
                  aria-current={i === index ? "true" : undefined}
                  title={slide.label}
                >
                  <div
                    className={`pointer-events-none aspect-video overflow-hidden rounded-md transition ${
                      i === index ? "ring-2 ring-accent ring-offset-2 ring-offset-stage" : "ring-1 ring-stage-line group-hover:ring-stage-ink-2/60"
                    }`}
                  >
                    <SlideView slide={slide} {...look(slide)} />
                  </div>
                  <div className={`mt-1 truncate text-[11.5px] ${i === index ? "font-bold text-stage-ink" : "text-stage-ink-2"}`}>
                    {slide.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function groupByItem(slides: ResolvedSlide[], itemStarts: number[], titleOf: (slide: ResolvedSlide) => string) {
  const starts = itemStarts.length ? itemStarts : [0];
  return starts
    .map((start, n) => {
      const end = starts[n + 1] ?? slides.length;
      const items = slides.slice(start, end).map((slide, k) => ({ slide, i: start + k }));
      return { start, title: items[0] ? titleOf(items[0].slide) : "", slides: items };
    })
    .filter((g) => g.slides.length > 0);
}

function Badge({ tone, children }: { tone: "live" | "frozen"; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-bold ${
        tone === "live" ? "bg-live text-white" : "bg-sky-400 text-sky-950"
      }`}
    >
      {children}
    </span>
  );
}

function ScreenButton({
  label,
  hotkey,
  active,
  onClick,
  children,
  tone = "live",
}: {
  label: string;
  hotkey: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: "live" | "frozen";
}) {
  const t = useT();
  const on = tone === "live" ? "!border-live !bg-live !text-white" : "!border-sky-400 !bg-sky-400 !text-sky-950";
  return (
    <button
      className={`btn-stage h-auto flex-col gap-0.5 px-1 py-1.5 ${active ? on : ""}`}
      onClick={onClick}
      aria-pressed={active}
      title={t("stage.withKey", { label, key: hotkey })}
    >
      {children}
      <span className="flex max-w-full items-center gap-1 text-[11.5px]">
        <span className="truncate">{label}</span> <span className="kbd !h-4 !min-w-4 !text-[10px]">{hotkey}</span>
      </span>
    </button>
  );
}

/** The slide on screen, with its words coloured as they are sung. On its own, so the slide list below isn't drawn again every second. */
function LiveSlide(props: ComponentProps<typeof SlideView>) {
  const follow = useStore(musicPlayer.store, (s) => s.follow);
  return <SlideView {...props} follow={follow} />;
}
