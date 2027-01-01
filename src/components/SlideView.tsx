import { useEffect, useRef, useState } from "react";
import { formatClock, remainingSeconds } from "../lib/countdown";
import type { FollowState } from "../lib/followWords";
import type { ScreenMode } from "../lib/presenter";
import { highlightColor } from "../lib/highlight";
import { backgroundCss, BUILTIN_THEMES, FONT_STACKS } from "../lib/themes";
import type { CountdownConfig, ImageFit, LogoSettings, ResolvedSlide, Theme } from "../lib/types";
import { AnnouncementsSlide, Fit, RichTextSlide, textStyle, WithPicture } from "./RichSlides";
import { CanvasSlide } from "./CanvasSlide";
import { ContactSlide, OfferingSlide } from "./InfoSlides";
import { ServiceStartSlide } from "./ServiceStartSlide";
import { CountIn, SungText } from "./SungText";
import { SpotlightSlide } from "./SpotlightSlide";
import { useMediaUrl } from "./useMediaUrl";
import { useT } from "../i18n/react";

interface Props {
  slide: ResolvedSlide | undefined;
  screen?: ScreenMode;
  theme?: Theme;
  logo?: LogoSettings;
  /** When the slide was shown (epoch ms), for countdowns. */
  shownAt?: number;
  /** True in the output window: videos play with sound. Previews are always muted. */
  live?: boolean;
  /** The words being sung. Drawn only if they are this slide's. */
  follow?: FollowState;
}

/**
 * Renders one slide, filling its parent. Used by the operator previews, the editors and the
 * output window, so what you see is what the congregation sees. Sizes use container units, so
 * a thumbnail and a 4K projector look the same.
 */
/** Words over a darkened background picture are always light, whatever the theme says. */
function overPicture(theme: Theme, slide: ResolvedSlide | undefined): Theme {
  return slide?.picture?.position === "background" && slide.picture.mediaId
    ? { ...theme, text: { ...theme.text, color: "#ffffff", shadow: true } }
    : theme;
}

export function SlideView({ slide, screen = "normal", theme: themeProp = BUILTIN_THEMES[0], logo, shownAt = Date.now(), live = false, follow }: Props) {
  const theme = overPicture(themeProp, slide);
  if (screen === "black") return <div className="h-full w-full bg-black" />;
  if (screen === "white") return <div className="h-full w-full bg-white" />;

  const kind = slide?.kind;
  const isMedia = kind === "image" || kind === "video";
  // The contact slide shows the logo large, so not in the corner as well.
  const bigLogo = kind === "contact" && !!slide?.contact?.showLogo;
  const showCornerLogo = screen === "normal" && theme.showLogo && !!logo?.mediaId && !isMedia && !bigLogo;

  // Only the slide being sung: someone may have moved on to another one.
  const sung = slide?.timed && screen === "normal" && follow?.slideKey === slide.key ? follow : undefined;
  const sungColor = slide?.timed ? highlightColor(themeProp) : undefined;

  return (
    <div className="relative h-full w-full overflow-hidden select-none" style={{ containerType: "size" }}>
      {/* Media slides cover the theme background with black so letterboxing looks clean. */}
      {isMedia && screen === "normal" ? (
        <div className="absolute inset-0 bg-black" />
      ) : slide?.canvasBackground && screen !== "logo" ? (
        <div className="absolute inset-0" style={{ background: slide.canvasBackground }} />
      ) : (
        <Background theme={theme} />
      )}

      <div className="absolute inset-0">
        <WithPicture picture={screen === "normal" ? slide?.picture : undefined}>
          {screen === "logo" ? (
            <BigLogo logo={logo} theme={theme} />
          ) : kind === "image" ? (
            <MediaImage id={slide!.mediaRef} fit={slide!.fit ?? "contain"} />
          ) : kind === "video" ? (
            <MediaVideo id={slide!.mediaRef} fit={slide!.fit ?? "contain"} loop={!!slide!.loop} muted={!live || !!slide!.muted} />
          ) : kind === "countdown" ? (
            <Countdown title={slide!.title} config={slide!.countdown!} shownAt={shownAt} theme={theme} />
          ) : kind === "offering" && slide!.offering ? (
            <OfferingSlide slide={slide!} theme={theme} />
          ) : kind === "contact" && slide!.contact ? (
            <ContactSlide slide={slide!} theme={theme} logo={logo} />
          ) : kind === "servicestart" && slide!.carousel && slide!.countdown ? (
            <ServiceStartSlide slide={slide!} theme={theme} shownAt={shownAt} />
          ) : kind === "spotlight" && slide!.spotlight ? (
            <SpotlightSlide slide={slide!} theme={theme} shownAt={shownAt} />
          ) : kind === "announcements" && slide!.announcements ? (
            <AnnouncementsSlide slide={slide!} theme={theme} />
          ) : slide?.canvas ? (
            <CanvasSlide elements={slide.canvas} theme={theme} />
          ) : slide?.rich ? (
            <RichTextSlide slide={slide} theme={theme} />
          ) : kind === "blank" || !slide ? null : (
            <FitText title={slide.title} lines={slide.lines} theme={theme} follow={sung} sungColor={sungColor} />
          )}
        </WithPicture>
      </div>

      {sungColor && screen === "normal" && <CountIn follow={sung} color={sungColor} shadow={theme.text.shadow} />}

      {showCornerLogo && <CornerLogo logo={logo!} />}

      {screen === "normal" && slide?.footer && (
        <div
          className="absolute inset-x-0 bottom-0 truncate px-[3%] pb-[1.5%] text-center"
          style={{
            // Beside a picture, the credit sits under the words, not over the picture.
            left: slide.picture?.mediaId && slide.picture.position === "left" ? "42%" : undefined,
            right: slide.picture?.mediaId && slide.picture.position === "right" ? "42%" : undefined,
            fontSize: "max(7px, 2.6cqh)",
            color: isMedia ? "rgba(255,255,255,0.85)" : theme.text.color,
            opacity: isMedia ? 1 : 0.75,
            fontFamily: FONT_STACKS[theme.text.font],
            textShadow: theme.text.shadow || isMedia ? "0 1px 4px rgba(0,0,0,.8)" : undefined,
          }}
        >
          {slide.footer}
        </div>
      )}
    </div>
  );
}

function Background({ theme }: { theme: Theme }) {
  const bg = theme.background;
  const url = useMediaUrl(bg.type === "image" || bg.type === "video" ? bg.mediaId : undefined);
  return (
    <div className="absolute inset-0" style={{ background: backgroundCss(theme) }}>
      {bg.type === "image" && url && <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {bg.type === "video" && url && (
        <video src={url} className="absolute inset-0 h-full w-full object-cover" autoPlay loop muted playsInline />
      )}
      {(bg.type === "image" || bg.type === "video") && bg.overlay > 0 && (
        <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${bg.overlay})` }} />
      )}
    </div>
  );
}

/** Lyrics, shrunk until they fit inside the safe margins (PRODUCT_PLAN.md §5.4). With `sungColor`, words can be coloured as they are sung. */
function FitText({ title, lines, theme, follow, sungColor }: { title?: string; lines: string[]; theme: Theme; follow?: FollowState; sungColor?: string }) {
  const t = theme.text;
  return (
    <div className="h-full w-full p-[6%]">
      <Fit maxRatio={0.16 * t.scale} contentKey={`${title}\u0000${lines.join("\n")}\u0000${t.font}${t.uppercase}`} align={t.align}>
        <div className="leading-tight font-semibold" style={textStyle(theme)}>
          {title && <div className="mb-[0.35em] text-[1.2em] font-bold">{title}</div>}
          {sungColor ? <SungText text={lines.join("\n")} follow={follow} color={sungColor} /> : <div className="whitespace-pre-wrap">{lines.join("\n")}</div>}
        </div>
      </Fit>
    </div>
  );
}
function MediaImage({ id, fit }: { id?: string; fit: ImageFit }) {
  const url = useMediaUrl(id);
  if (!url) return <Missing id={id} />;
  return <img src={url} alt="" className="h-full w-full" style={{ objectFit: fit }} />;
}

function MediaVideo({ id, fit, loop, muted }: { id?: string; fit: ImageFit; loop: boolean; muted: boolean }) {
  const url = useMediaUrl(id);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || !url) return;
    video.muted = muted;
    // Browsers may block autoplay with sound; fall back to muted playback.
    video.play().catch(() => {
      video.muted = true;
      void video.play().catch(() => undefined);
    });
  }, [url, muted]);

  if (!url) return <Missing id={id} />;
  return <video ref={ref} src={url} className="h-full w-full" style={{ objectFit: fit }} loop={loop} playsInline muted={muted} />;
}

function Missing({ id }: { id?: string }) {
  const t = useT();
  if (!id) return null;
  return (
    <div data-loading-media className="flex h-full items-center justify-center text-white/40" style={{ fontSize: "4cqh" }}>
      {t("slide.loadingMedia")}
    </div>
  );
}

function Countdown({ title, config, shownAt, theme }: { title?: string; config: CountdownConfig; shownAt: number; theme: Theme }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const left = remainingSeconds(config, shownAt, now);
  const done = left === 0 && !!config.endText;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-[6%] text-center" style={textStyle(theme)}>
      {title && (
        <div className="font-semibold" style={{ fontSize: "8cqh" }}>
          {title}
        </div>
      )}
      <div className="font-bold tabular-nums leading-none" style={{ fontSize: done ? "12cqh" : "28cqh" }}>
        {done ? config.endText : formatClock(left)}
      </div>
    </div>
  );
}

const CORNER: Record<LogoSettings["position"], string> = {
  "top-left": "left-[3%] top-[4%]",
  "top-right": "right-[3%] top-[4%]",
  "bottom-left": "left-[3%] bottom-[7%]",
  "bottom-right": "right-[3%] bottom-[7%]",
};

function CornerLogo({ logo }: { logo: LogoSettings }) {
  const url = useMediaUrl(logo.mediaId);
  if (!url) return null;
  return (
    <img
      src={url}
      alt=""
      className={`absolute w-auto ${CORNER[logo.position]}`}
      style={{ height: `${logo.size}cqh`, opacity: logo.opacity }}
    />
  );
}

/** The "L" (logo) screen: big logo, or the church name if there is no logo. */
function BigLogo({ logo, theme }: { logo?: LogoSettings; theme: Theme }) {
  const t = useT();
  const url = useMediaUrl(logo?.mediaId);
  return (
    <div className="flex h-full w-full items-center justify-center p-[10%]">
      {url ? (
        <img src={url} alt="" className="max-h-[55cqh] max-w-[70cqw] object-contain" />
      ) : (
        <div className="text-center font-semibold" style={{ ...textStyle(theme), fontSize: "9cqh" }}>
          {logo?.churchName || t("slide.welcome")}
        </div>
      )}
    </div>
  );
}
