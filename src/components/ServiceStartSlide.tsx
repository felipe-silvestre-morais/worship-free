import { Calendar, MapPin } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { formatClock, remainingSeconds } from "../lib/countdown";
import { announcementColumns } from "../lib/slides";
import type { AnnouncementEntry, ResolvedSlide, Theme } from "../lib/types";
import { Fit, IconBadge, noticeCardStyle, textStyle } from "./RichSlides";
import { useMediaUrl } from "./useMediaUrl";
import { useT } from "../i18n/react";

/**
 * Before the service: the countdown in the top corner, and one group of notices at a time,
 * moving on every few seconds. Which group shows is worked out from when the slide was shown,
 * so the projector and the operator's preview always agree.
 */
export function ServiceStartSlide({ slide, theme, shownAt }: { slide: ResolvedSlide; theme: Theme; shownAt: number }) {
  const t = useT();
  const { groups, seconds, accent } = slide.carousel!;
  const config = slide.countdown!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  // `now` can lag behind `shownAt` for a moment when the slide is shown again (e.g. in a preview).
  const left = remainingSeconds(config, shownAt, Math.max(now, shownAt));
  const manual = config.mode === "manual";
  const finished = left === 0 && !!config.endText;
  // When it reaches zero, the end text gets its own moment (see Finale); the corner shows 0:00.
  const clock = formatClock(left);
  const period = seconds * 1000;
  const elapsed = Math.max(0, now - shownAt);
  const pinned = groups.findIndex((g) => g.id === slide.focus);
  const round = pinned >= 0 ? 0 : Math.floor(elapsed / period);
  const index = pinned >= 0 ? pinned : groups.length > 0 ? round % groups.length : -1;
  const group = groups[index];
  const style: CSSProperties = { ...textStyle(theme), textAlign: "left" };
  const soft = (pct: number) => `color-mix(in srgb, ${theme.text.color} ${pct}%, transparent)`;

  // At zero, everything else fades and shrinks away and the end text grows in, centre stage.
  const withFinale = (body: ReactNode) => (
    <div className="relative h-full w-full overflow-hidden">
      <div className={`h-full w-full ${finished ? "wf-finale-out" : ""}`}>{body}</div>
      {finished && <Finale text={config.endText!} accent={accent} theme={theme} />}
    </div>
  );

  // No countdown: the slide after the notices is the end text, on its own.
  if (slide.finale)
    return (
      <div className="relative h-full w-full overflow-hidden">
        <Finale text={config.endText ?? ""} accent={accent} theme={theme} />
      </div>
    );

  // No groups yet: just the countdown, like a countdown slide.
  if (!group)
    return withFinale(
      <div className="flex h-full w-full flex-col items-center justify-center p-[6%] text-center" style={textStyle(theme)}>
        {slide.title && <div className="font-semibold" style={{ fontSize: "8cqh" }}>{slide.title}</div>}
        {!manual && (
          <div className="font-bold tabular-nums leading-none" style={{ fontSize: "28cqh" }}>
            {clock}
          </div>
        )}
      </div>,
    );

  const entries = group.entries.filter((e) => e.title.trim());
  const cols = announcementColumns(entries.length);

  return withFinale(
    <div className="flex h-full w-full flex-col px-[5.5%] pt-[4.5%] pb-[3.5%]" style={style}>
      {/* The group's name on the left (it changes), the countdown on the right (it stays) */}
      <div className="relative flex shrink-0 items-end gap-[4cqh] pb-[2.6cqh]">
        {/* An accent line under the header that fades out towards the countdown */}
        <div
          className="absolute inset-x-0 bottom-0 h-[0.4cqh] rounded-full"
          style={{ background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 25%, transparent) 70%, ${soft(12)})` }}
        />
        <div key={`${group.id}:${round}`} className="wf-group-in flex min-w-0 flex-1 items-center gap-[2.2cqh]">
          <IconBadge icon={group.icon} accent={accent} size="10.5cqh" />
          <span className="min-w-0 truncate font-bold leading-[1.05]" style={{ fontSize: "8.4cqh" }}>
            {group.name}
          </span>
        </div>
        <div className="shrink-0 text-right">
          {slide.title && (
            <div className="font-semibold opacity-70" style={{ fontSize: "3.3cqh", marginBottom: "0.4cqh" }}>
              {slide.title}
            </div>
          )}
          {!manual && (
            <div className="font-bold tabular-nums" style={{ fontSize: "11.5cqh", lineHeight: 0.95, letterSpacing: "-0.01em" }}>
              {clock}
            </div>
          )}
        </div>
      </div>

      {/* This group's notices; they slide in with the name */}
      <div key={`${group.id}:${round}:notices`} className="wf-group-in min-h-0 flex-1 pt-[3.2cqh]" style={{ animationDelay: "80ms" }}>
        {entries.length > 0 && (
          <Fit maxRatio={entries.length === 1 ? 0.12 : entries.length === 2 ? 0.095 : 0.075} contentKey={JSON.stringify(entries) + theme.text.font} fullWidth valign="top">
            <div className="grid gap-[0.75em]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {entries.map((entry) => (
                <Notice key={entry.id} entry={entry} accent={accent} />
              ))}
            </div>
          </Fit>
        )}
      </div>

      {/* What comes next, and how long until it does */}
      {groups.length > 1 && pinned < 0 && (
        <div className="shrink-0 pt-[2cqh]">
          <div className="flex gap-[3cqh] overflow-hidden whitespace-nowrap" style={{ fontSize: "2.7cqh" }}>
            {groups.map((g, i) => (
              <span key={g.id} className={i === index ? "font-bold" : "font-medium opacity-50"}>
                {g.name || t("slide.notices")}
              </span>
            ))}
          </div>
          <div className="mt-[1.1cqh] h-[0.5cqh] overflow-hidden rounded-full" style={{ background: soft(14) }}>
            <div
              key={round}
              className="wf-progress h-full origin-left rounded-full"
              style={{ background: accent, animationDuration: `${seconds}s`, animationDelay: `-${elapsed % period}ms` }}
            />
          </div>
        </div>
      )}
    </div>,
  );
}

/**
 * The end text, when the countdown reaches zero: a soft glow of the accent colour, the words
 * growing into place from a blur, and a line drawing itself underneath. Shorter words get
 * bigger type, so "Welcome!" fills the screen and a sentence still fits.
 */
function Finale({ text, accent, theme }: { text: string; accent: string; theme: Theme }) {
  const size = text.length <= 12 ? "19cqh" : text.length <= 24 ? "13cqh" : text.length <= 48 ? "9cqh" : "6.5cqh";
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-[7%] text-center" style={textStyle(theme)}>
      <div
        className="wf-finale-glow pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(ellipse 60% 50% at 50% 50%, color-mix(in srgb, ${accent} 30%, transparent), transparent 70%)` }}
      />
      <div className="wf-finale-in relative font-bold leading-[1.05] break-words" style={{ fontSize: size, maxWidth: "100%" }}>
        {text}
      </div>
      <div className="wf-finale-line relative mt-[3.5cqh] h-[0.8cqh] w-[22cqh] rounded-full" style={{ background: accent }} />
    </div>
  );
}

/** One notice: a small icon beside the title, then when, where and the details under the title. */
function Notice({ entry, accent }: { entry: AnnouncementEntry; accent: string }) {
  const url = useMediaUrl(entry.imageId);
  return (
    <div className="overflow-hidden rounded-[0.5em]" style={noticeCardStyle(accent, "left")}>
      {url && <img src={url} alt="" className="w-full object-cover" style={{ height: "5em" }} />}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[0.55em] py-[0.75em] pr-[0.85em] pl-[1em]">
        <IconBadge icon={entry.icon} accent={accent} size="1.5em" />
        <div className="text-[1.2em] leading-[1.15] font-bold">{entry.title}</div>
        {(entry.when || entry.where) && (
          <div className="col-start-2 mt-[0.3em] flex flex-wrap gap-x-[0.9em] gap-y-[0.1em] text-[0.85em] font-semibold opacity-80">
            {entry.when && (
              <span className="inline-flex items-center gap-[0.3em]">
                <Calendar style={{ width: "0.95em", height: "0.95em" }} /> {entry.when}
              </span>
            )}
            {entry.where && (
              <span className="inline-flex items-center gap-[0.3em]">
                <MapPin style={{ width: "0.95em", height: "0.95em" }} /> {entry.where}
              </span>
            )}
          </div>
        )}
        {entry.details && <div className="col-start-2 mt-[0.3em] text-[0.88em] leading-[1.35] font-medium whitespace-pre-line opacity-90">{entry.details}</div>}
      </div>
    </div>
  );
}
