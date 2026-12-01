import { Calendar, MapPin } from "lucide-react";
import { Fragment, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { parseRich, type Block, type Span } from "../lib/richText";
import { announcementColumns } from "../lib/slides";
import { FONT_STACKS } from "../lib/themes";
import type { AnnouncementEntry, AnnouncementIcon, ResolvedSlide, SlidePicture, Theme } from "../lib/types";
import { announcementIcon } from "./announcementIcons";
import { useMediaUrl } from "./useMediaUrl";

export function textStyle(theme: Theme): CSSProperties {
  return {
    color: theme.text.color,
    fontFamily: FONT_STACKS[theme.text.font],
    textAlign: theme.text.align,
    textTransform: theme.text.uppercase ? "uppercase" : undefined,
    textShadow: theme.text.shadow ? "0 0.04em 0.18em rgba(0,0,0,0.75)" : undefined,
  };
}

const JUSTIFY = { top: "justify-start", middle: "justify-center", bottom: "justify-end" } as const;
const ITEMS = { left: "items-start", center: "items-center", right: "items-end" } as const;

/**
 * Sets the font size of its content to the largest that fits the box (at most `maxRatio` × the
 * box height), so every size inside should be in em. Used by every slide with text on it.
 */
export function Fit({
  maxRatio,
  contentKey,
  valign = "middle",
  align = "center",
  fullWidth = false,
  className = "",
  children,
}: {
  maxRatio: number;
  /** Changes whenever the content changes, to fit again. */
  contentKey: string;
  valign?: keyof typeof JUSTIFY;
  align?: keyof typeof ITEMS;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const fits = () => text.scrollHeight <= box.clientHeight + 0.5 && text.scrollWidth <= box.clientWidth + 0.5;
    const fit = () => {
      const max = Math.max(6, box.clientHeight * maxRatio);
      text.style.fontSize = `${max}px`;
      if (fits()) return;
      let lo = 3;
      let hi = max;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        text.style.fontSize = `${mid}px`;
        if (fits()) lo = mid;
        else hi = mid;
      }
      text.style.fontSize = `${lo}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit());
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [contentKey, maxRatio]);

  return (
    <div ref={boxRef} className={`flex h-full w-full min-w-0 flex-col overflow-hidden ${JUSTIFY[valign]} ${ITEMS[align]} ${className}`}>
      <div ref={textRef} className={`max-w-full shrink-0 ${fullWidth ? "w-full" : ""}`}>
        {children}
      </div>
    </div>
  );
}

/** The look of one run of text: bold, italic, underline, colour, size (relative to the box) and font. */
export function spanLook(s: Omit<Span, "text">): CSSProperties {
  const look: CSSProperties = {};
  if (s.bold) look.fontWeight = 800;
  if (s.italic) look.fontStyle = "italic";
  if (s.underline) look.textDecoration = "underline";
  if (s.color) look.color = s.color;
  if (s.size !== undefined && s.size !== 1) look.fontSize = `${s.size}em`;
  if (s.font) look.fontFamily = FONT_STACKS[s.font];
  return look;
}

function Spans({ spans }: { spans: Span[] }) {
  return (
    <>
      {spans.map((s, i) => {
        const look = spanLook(s);
        return Object.keys(look).length === 0 ? (
          <Fragment key={i}>{s.text}</Fragment>
        ) : (
          <span key={i} style={look}>
            {s.text}
          </span>
        );
      })}
    </>
  );
}

/** Paragraphs, headings and bullets from richText.ts. Sizes are in em of the surrounding text. */
export function RichBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block, i) => {
        const gap = i < blocks.length - 1 ? "mb-[0.55em]" : "";
        if (block.type === "heading")
          return (
            <div key={i} className={`text-[1.2em] leading-[1.15] font-bold ${gap}`}>
              <Spans spans={block.spans} />
            </div>
          );
        if (block.type === "bullets")
          return (
            <ul key={i} className={`inline-block text-left ${gap}`}>
              {block.items.map((item, j) => (
                <li key={j} className="flex gap-[0.45em]">
                  <span className="opacity-70">•</span>
                  <span>
                    <Spans spans={item} />
                  </span>
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i} className={gap}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Spans spans={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </>
  );
}

/** Text slides (with their picture and layout) and scripture. */
export function RichTextSlide({ slide, theme }: { slide: ResolvedSlide; theme: Theme }) {
  const { body, layout } = slide.rich!;
  const isText = slide.kind === "text";
  const align = isText ? layout.align : theme.text.align;
  const url = useMediaUrl(isText ? layout.imageId : undefined);
  const blocks = useMemo(() => parseRich(body), [body]);
  const position = url ? layout.imagePosition : undefined;
  const maxRatio = (isText ? 0.15 : 0.11) * (isText ? layout.scale : theme.text.scale);

  const panel: CSSProperties = layout.panel && isText ? { background: "rgba(0,0,0,0.5)", borderRadius: "0.45em", padding: "0.55em 0.8em" } : {};

  const text = (
    <Fit
      maxRatio={maxRatio}
      contentKey={`${slide.title}\u0000${body}\u0000${position}\u0000${align}\u0000${layout.panel}${theme.text.font}${theme.text.uppercase}`}
      valign={isText ? layout.valign : "middle"}
      align={align}
    >
      <div className={isText ? "font-semibold leading-[1.2]" : "font-medium leading-[1.3]"} style={{ ...textStyle(theme), textAlign: align, ...panel }}>
        {slide.title && <div className="mb-[0.35em] text-[1.3em] leading-[1.1] font-bold">{slide.title}</div>}
        <RichBlocks blocks={blocks} />
      </div>
    </Fit>
  );

  if (position === "background")
    return (
      <div className="absolute inset-0">
        <img src={url} alt="" className="absolute inset-0 h-full w-full" style={{ objectFit: layout.imageFit }} />
        <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${layout.imageDim})` }} />
        <div className="absolute inset-0 p-[6%]">{text}</div>
      </div>
    );

  if (position === "top")
    return (
      <div className="flex h-full w-full flex-col">
        <Picture url={url!} fit={layout.imageFit} className="h-[46%] w-full" />
        <div className="min-h-0 flex-1 px-[6%] py-[3.5%]">{text}</div>
      </div>
    );

  if (position === "left" || position === "right")
    return (
      <div className={`flex h-full w-full ${position === "left" ? "flex-row" : "flex-row-reverse"}`}>
        <Picture url={url!} fit={layout.imageFit} className="h-full w-[44%]" />
        <div className="min-w-0 flex-1 p-[5.5%]">{text}</div>
      </div>
    );

  return <div className="h-full w-full p-[6%]">{text}</div>;
}

/**
 * Puts a slide's picture beside, above or behind whatever is drawn (`children`). With no picture
 * (or one that is not in the media store) the children are drawn as they are.
 */
export function WithPicture({ picture, children }: { picture?: SlidePicture; children: ReactNode }) {
  const url = useMediaUrl(picture?.mediaId);
  if (!picture || !url) return <>{children}</>;
  const { position, fit, dim } = picture;
  if (position === "background")
    return (
      <div className="relative h-full w-full">
        <img src={url} alt="" className="absolute inset-0 h-full w-full" style={{ objectFit: fit }} />
        <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${dim})` }} />
        <div className="absolute inset-0">{children}</div>
      </div>
    );
  if (position === "top")
    return (
      <div className="flex h-full w-full flex-col">
        <Picture url={url} fit={fit} className="h-[42%] w-full" />
        <div className="relative min-h-0 flex-1">{children}</div>
      </div>
    );
  return (
    <div className={`flex h-full w-full ${position === "left" ? "flex-row" : "flex-row-reverse"}`}>
      <Picture url={url} fit={fit} className="h-full w-[42%]" />
      <div className="relative min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Picture({ url, fit, className }: { url: string; fit: "contain" | "cover"; className: string }) {
  return (
    <div className={`shrink-0 overflow-hidden ${fit === "contain" ? "p-[2.5%]" : ""} ${className}`}>
      <img src={url} alt="" className="h-full w-full" style={{ objectFit: fit }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------

/** White or near-black, whichever reads better on `hex`. */
export function inkOn(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return "#fff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111614" : "#ffffff";
}

export function IconBadge({ icon, accent, size }: { icon: AnnouncementIcon; accent: string; size: string }) {
  const Icon = announcementIcon(icon);
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: accent }}>
      <Icon style={{ width: "52%", height: "52%" }} color={inkOn(accent)} strokeWidth={2.2} />
    </span>
  );
}

export function Meta({ entry }: { entry: AnnouncementEntry }) {
  if (!entry.when && !entry.where) return null;
  return (
    <div className="mt-[0.3em] flex flex-wrap gap-x-[0.9em] gap-y-[0.1em] text-[0.78em] font-semibold opacity-85">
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
  );
}

export function AnnouncementsSlide({ slide, theme }: { slide: ResolvedSlide; theme: Theme }) {
  const a = slide.announcements!;
  const key = JSON.stringify(a);
  const style: CSSProperties = { ...textStyle(theme), textAlign: "left" };

  if (a.single && a.entries[0]) return <SingleAnnouncement entry={a.entries[0]} heading={a.heading} accent={a.accent} style={style} contentKey={key} />;

  return (
    <div className="h-full w-full px-[5%] py-[4.5%]">
      <Fit maxRatio={0.1} contentKey={`${key}${theme.text.font}`} fullWidth>
        <div style={style}>
          {a.heading && <div className="mb-[0.6em] text-center text-[1.7em] leading-[1.1] font-bold">{a.heading}</div>}
          <AnnouncementGrid entries={a.entries} accent={a.accent} columns={a.columns} />
        </div>
      </Fit>
    </div>
  );
}

/** Notices as cards in columns; one column makes a list with the icon beside the text. */
/**
 * A notice card tinted with the slide's accent colour: a soft glow of the colour, a thin border
 * of it, and a solid stripe along one edge, so notices feel part of the design rather than grey
 * boxes. Works on light and dark themes, since everything is the accent at some strength.
 */
export function noticeCardStyle(accent: string, edge: "top" | "left"): CSSProperties {
  const tint = (pct: number) => `color-mix(in srgb, ${accent} ${pct}%, transparent)`;
  const stripe = edge === "top" ? `inset 0 0.22em 0 ${accent}` : `inset 0.26em 0 0 ${accent}`;
  return {
    background: `linear-gradient(${edge === "top" ? "160deg" : "100deg"}, ${tint(22)}, ${tint(7)} 70%)`,
    border: `0.06em solid ${tint(42)}`,
    boxShadow: `${stripe}, 0 0.3em 0.9em rgba(0,0,0,0.18)`,
  };
}

export function AnnouncementGrid({
  entries,
  accent,
  columns,
}: {
  entries: AnnouncementEntry[];
  accent: string;
  columns?: number;
}) {
  const cols = announcementColumns(entries.length, columns);
  const list = cols === 1 && entries.length > 1;
  const card = noticeCardStyle(accent, list ? "left" : "top");
  return (
    <div className={`grid ${list ? "gap-[0.5em]" : "gap-[0.8em]"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {entries.map((entry) =>
        list ? <ListRow key={entry.id} entry={entry} accent={accent} style={card} /> : <Card key={entry.id} entry={entry} accent={accent} style={card} />,
      )}
    </div>
  );
}

function ListRow({ entry, accent, style }: { entry: AnnouncementEntry; accent: string; style: CSSProperties }) {
  const url = useMediaUrl(entry.imageId);
  return (
    <div className="flex items-center gap-[0.75em] overflow-hidden rounded-[0.55em] p-[0.6em] pl-[0.85em]" style={style}>
      <IconBadge icon={entry.icon} accent={accent} size="2.1em" />
      <div className="min-w-0 flex-1">
        <div className="text-[1.15em] leading-[1.15] font-bold">{entry.title}</div>
        <Meta entry={entry} />
        {entry.details && <div className="mt-[0.25em] text-[0.82em] leading-[1.3] font-medium whitespace-pre-line opacity-90">{entry.details}</div>}
      </div>
      {url && <img src={url} alt="" className="shrink-0 rounded-[0.35em] object-cover" style={{ height: "3.4em", width: "5.4em" }} />}
    </div>
  );
}

function Card({ entry, accent, style }: { entry: AnnouncementEntry; accent: string; style: CSSProperties }) {
  const url = useMediaUrl(entry.imageId);
  return (
    <div className="flex flex-col overflow-hidden rounded-[0.55em]" style={style}>
      {url && <img src={url} alt="" className="w-full object-cover" style={{ height: "5.2em" }} />}
      <div className="p-[0.85em] pt-[1em]">
        {/* Icon on top so the text gets the whole width of the card; it overlaps the picture's edge. */}
        <div className={url ? "-mt-[1.9em] mb-[0.4em]" : "mb-[0.45em]"}>
          <IconBadge icon={entry.icon} accent={accent} size="2.1em" />
        </div>
        <div className="min-w-0">
          <div className="text-[1.15em] leading-[1.15] font-bold">{entry.title}</div>
          <Meta entry={entry} />
          {entry.details && <div className="mt-[0.35em] text-[0.82em] leading-[1.3] font-medium whitespace-pre-line opacity-90">{entry.details}</div>}
        </div>
      </div>
    </div>
  );
}

function SingleAnnouncement({
  entry,
  heading,
  accent,
  style,
  contentKey,
}: {
  entry: AnnouncementEntry;
  heading?: string;
  accent: string;
  style: CSSProperties;
  contentKey: string;
}) {
  const url = useMediaUrl(entry.imageId);
  return (
    <div className="flex h-full w-full">
      <div className="min-w-0 flex-1 px-[6.5%] py-[6%]">
        <Fit maxRatio={0.11} contentKey={contentKey} align="left">
          <div style={style}>
            {heading && <div className="mb-[1em] text-[0.62em] font-semibold tracking-wide opacity-70">{heading}</div>}
            <IconBadge icon={entry.icon} accent={accent} size="2.3em" />
            <div className="mt-[0.45em] text-[1.65em] leading-[1.08] font-bold">{entry.title}</div>
            <div className="my-[0.45em] h-[0.12em] w-[2.6em] rounded-full" style={{ background: accent }} />
            <div className="text-[0.95em]">
              <Meta entry={entry} />
            </div>
            {entry.details && <div className="mt-[0.6em] text-[0.8em] leading-[1.35] font-medium whitespace-pre-line opacity-90">{entry.details}</div>}
          </div>
        </Fit>
      </div>
      {url && (
        <div className="h-full w-[42%] shrink-0">
          <img src={url} alt="" className="h-full w-full object-cover" />
        </div>
      )}
    </div>
  );
}
