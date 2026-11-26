import { useEffect, useState } from "react";
import type { ResolvedSlide, SpotlightBlock, Theme } from "../lib/types";
import { Fit, textStyle } from "./RichSlides";
import { useMediaUrl } from "./useMediaUrl";

/**
 * Blocks of text and a picture that take turns: the next one slides in as the last one slides
 * out. Which block shows is worked out from when the slide was shown, so the projector and the
 * operator's preview always agree.
 */
export function SpotlightSlide({ slide, theme, shownAt }: { slide: ResolvedSlide; theme: Theme; shownAt: number }) {
  const { blocks, seconds, accent, imageSide } = slide.spotlight!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (blocks.length < 2) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [blocks.length]);

  const period = seconds * 1000;
  const elapsed = Math.max(0, now - shownAt);
  const pinned = blocks.findIndex((b) => b.id === slide.focus);
  const round = pinned >= 0 ? 0 : Math.floor(elapsed / period);
  const index = pinned >= 0 ? pinned : blocks.length > 0 ? round % blocks.length : -1;
  const block = blocks[index];
  // The block that is leaving stays for the first moments of the next one.
  const leaving = pinned < 0 && blocks.length > 1 && round > 0 && elapsed % period < 1000 ? blocks[(round - 1) % blocks.length] : undefined;
  const soft = (pct: number) => `color-mix(in srgb, ${theme.text.color} ${pct}%, transparent)`;

  return (
    <div className="flex h-full w-full flex-col px-[5.5%] pt-[4.5%] pb-[3.5%]" style={{ ...textStyle(theme), textAlign: "left" }}>
      {slide.title && (
        <div className="relative shrink-0 pb-[2cqh]">
          <div className="truncate font-bold opacity-80" style={{ fontSize: "4cqh" }}>
            {slide.title}
          </div>
          <div className="absolute inset-x-0 bottom-0 h-[0.4cqh] rounded-full" style={{ background: `linear-gradient(90deg, ${accent}, ${soft(10)})` }} />
        </div>
      )}

      <div className="relative min-h-0 flex-1 pt-[2.5cqh]">
        {leaving && (
          <div key={`${round}:out`} className="wf-spot-out absolute inset-x-0 top-[2.5cqh] bottom-0">
            <Block block={leaving} accent={accent} theme={theme} imageSide={imageSide} />
          </div>
        )}
        {block && (
          <div key={`${round}:in`} className="wf-spot-in absolute inset-x-0 top-[2.5cqh] bottom-0">
            <Block block={block} accent={accent} theme={theme} imageSide={imageSide} />
          </div>
        )}
      </div>

      {blocks.length > 1 && pinned < 0 && (
        <div className="shrink-0 pt-[2cqh]">
          <div className="h-[0.5cqh] overflow-hidden rounded-full" style={{ background: soft(14) }}>
            <div
              key={round}
              className="wf-progress h-full origin-left rounded-full"
              style={{ background: accent, animationDuration: `${seconds}s`, animationDelay: `-${elapsed % period}ms` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Block({ block, accent, theme, imageSide }: { block: SpotlightBlock; accent: string; theme: Theme; imageSide: "left" | "right" }) {
  const url = useMediaUrl(block.imageId);
  const hasText = !!(block.title.trim() || block.text.trim());
  return (
    <div className={`flex h-full w-full items-stretch ${imageSide === "left" ? "flex-row-reverse" : "flex-row"}`} style={{ gap: "4cqh" }}>
      {hasText && (
        <div className="min-w-0 flex-1">
          <Fit maxRatio={0.12} contentKey={`${block.title}\u0000${block.text}${theme.text.font}`} align="left" fullWidth valign="middle">
            <div>
              {block.title.trim() && (
                <div className="leading-[1.1] font-bold" style={{ fontSize: "1.5em" }}>
                  {block.title}
                  <div className="mt-[0.3em] h-[0.12em] w-[2.2em] rounded-full" style={{ background: accent }} />
                </div>
              )}
              {block.text.trim() && <div className="mt-[0.5em] leading-[1.3] font-medium whitespace-pre-line opacity-95">{block.text}</div>}
            </div>
          </Fit>
        </div>
      )}
      {url && (
        <div className={`min-h-0 overflow-hidden rounded-[2cqh] ${hasText ? "w-[42%] shrink-0" : "w-full"}`} style={{ boxShadow: `0 0 0 0.5cqh ${accent}` }}>
          <img src={url} alt="" className="h-full w-full object-cover" />
        </div>
      )}
    </div>
  );
}
