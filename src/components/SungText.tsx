import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { dotsFilled, positionAt, wordFill, type FollowState } from "../lib/followWords";

/**
 * Draws now, and again on every frame while the music plays. It changes the page directly: drawing
 * the whole slide again 60 times a second would be too much for a slow computer.
 */
function useFollow(follow: FollowState | undefined, draw: (position: number | undefined) => void, deps: unknown[]) {
  useLayoutEffect(() => {
    let frame = 0;
    const next = () => {
      draw(follow && positionAt(follow, Date.now()));
      if (follow?.playing) frame = requestAnimationFrame(next);
    };
    next();
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, ...deps]);
}

/**
 * Lyrics whose words take a colour as they are sung. Every word is its own box, also when nothing is
 * playing, so no word moves when the music starts.
 */
export function SungText({ text, follow, color }: { text: string; follow?: FollowState; color: string }) {
  const parts = useMemo(() => text.split(/(\s+)/).filter(Boolean), [text]);
  const root = useRef<HTMLDivElement>(null);
  const times = useMemo(() => new Map(follow?.words.map((w) => [w.word, w])), [follow]);

  useFollow(
    follow,
    (position) => {
      const words = root.current!.querySelectorAll<HTMLElement>("[data-word]");
      // Times for other words than these would colour the wrong ones.
      const known = position !== undefined && times.size === words.length;
      words.forEach((word, i) => {
        const time = known ? times.get(i) : undefined;
        const fill = time ? wordFill(time, position!) : 0;
        const over = word.lastElementChild as HTMLElement;
        word.style.color = fill === 1 ? color : "";
        over.style.visibility = fill > 0 && fill < 1 ? "visible" : "hidden";
        // A little outside the box, for letters that reach over its edge.
        over.style.clipPath = `inset(-0.3em ${(1 - fill) * 100}% -0.3em -0.2em)`;
      });
    },
    [times, parts, color],
  );

  let word = 0;
  return (
    <div ref={root} className="whitespace-pre-wrap">
      {parts.map((part, i) =>
        /^\s/.test(part) ? (
          part
        ) : (
          <span key={`${i}:${part}`} data-word={word++} className="relative inline-block">
            {part}
            <span aria-hidden className="absolute inset-0" style={{ color, textShadow: "none", visibility: "hidden" }}>
              {part}
            </span>
          </span>
        ),
      )}
    </div>
  );
}

/** Three dots in the empty space at the top of the slide, filled one per beat before the singing starts. */
export function CountIn({ follow, color, shadow }: { follow?: FollowState; color: string; shadow: boolean }) {
  const root = useRef<HTMLDivElement>(null);

  useFollow(
    follow,
    (position) => {
      const filled = position === undefined ? undefined : dotsFilled(follow!, position);
      root.current!.style.visibility = filled ? "visible" : "hidden";
      [...root.current!.children].forEach((dot, i) => {
        (dot as HTMLElement).style.background = i < (filled ?? 0) ? color : "transparent";
      });
    },
    [color],
  );

  const dot: CSSProperties = {
    width: "3.5cqh",
    height: "3.5cqh",
    borderRadius: "50%",
    border: `0.5cqh solid ${color}`,
    boxShadow: shadow ? "0 0.1cqh 0.6cqh rgba(0,0,0,0.75)" : undefined,
  };
  return (
    <div ref={root} aria-hidden data-count-in className="absolute inset-x-0 flex justify-center" style={{ top: "3.75cqh", gap: "2.5cqh", visibility: "hidden" }}>
      {(follow?.count?.beats ?? []).map((_, i) => (
        <div key={i} style={dot} />
      ))}
    </div>
  );
}
