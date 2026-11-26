import { ImagePlus } from "lucide-react";
import { useMemo, type CSSProperties } from "react";
import { withAlpha } from "../lib/canvas";
import { parseRich } from "../lib/richText";
import { FONT_STACKS } from "../lib/themes";
import type { CanvasElement, CanvasText, Theme } from "../lib/types";
import { announcementIcon } from "./announcementIcons";
import { RichBlocks } from "./RichSlides";
import { useMediaUrl } from "./useMediaUrl";
import { useT } from "../i18n/react";

/** Where a box sits on the slide. Needs a parent with position: relative and container units. */
export function boxStyle(el: CanvasElement): CSSProperties {
  return { left: `${el.x}%`, top: `${el.y}%`, width: `${el.w}%`, height: `${el.h}%`, opacity: el.opacity ?? 1 };
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;

/** The style of a text box's text; also used by the editor's typing box so nothing jumps. */
export function textBoxStyle(el: CanvasText, theme: Theme): CSSProperties {
  const shadow = el.shadow ?? theme.text.shadow;
  return {
    color: el.color ?? theme.text.color,
    fontFamily: FONT_STACKS[el.font ?? theme.text.font],
    fontSize: `${el.size}cqh`,
    fontWeight: el.bold ? 700 : 500,
    fontStyle: el.italic ? "italic" : undefined,
    textAlign: el.align,
    textTransform: theme.text.uppercase ? "uppercase" : undefined,
    textShadow: shadow ? "0 0.04em 0.18em rgba(0,0,0,0.75)" : undefined,
    lineHeight: 1.2,
  };
}

/** Padding inside a text box that has a colour behind it, so the words don't touch the edge. */
export function textBoxPadding(el: CanvasText): string | undefined {
  return el.fill ? `${el.size * 0.45}cqh ${el.size * 0.7}cqh` : undefined;
}

function TextView({ el, theme }: { el: CanvasText; theme: Theme }) {
  const blocks = useMemo(() => parseRich(el.text), [el.text]);
  return (
    <div
      className="flex h-full w-full flex-col"
      style={{
        justifyContent: JUSTIFY[el.valign],
        background: el.fill ? withAlpha(el.fill, el.fillOpacity ?? 1) : undefined,
        borderRadius: el.radius ? `${el.radius}cqh` : undefined,
        padding: textBoxPadding(el),
      }}
    >
      <div style={textBoxStyle(el, theme)}>
        <RichBlocks blocks={blocks} />
      </div>
    </div>
  );
}

function ImageView({ el, placeholder }: { el: Extract<CanvasElement, { type: "image" }>; placeholder: boolean }) {
  const t = useT();
  const url = useMediaUrl(el.mediaId || undefined);
  const radius = el.radius ? `${el.radius}cqh` : undefined;
  if (!url) {
    if (!placeholder) return null;
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-[1cqh] border-2 border-dashed border-white/50 bg-white/10 text-white/80"
        style={{ borderRadius: radius, fontSize: "3cqh" }}
      >
        <ImagePlus style={{ width: "6cqh", height: "6cqh" }} />
        {el.mediaId ? t("common.loading") : t("canvas.picture")}
      </div>
    );
  }
  return <img src={url} alt="" draggable={false} className="h-full w-full" style={{ objectFit: el.fit, borderRadius: radius }} />;
}

/** One element, filling its box. `placeholder` shows empty picture boxes (in the editor only). */
export function CanvasElementView({ el, theme, placeholder = false }: { el: CanvasElement; theme: Theme; placeholder?: boolean }) {
  switch (el.type) {
    case "text":
      return <TextView el={el} theme={theme} />;
    case "image":
      return <ImageView el={el} placeholder={placeholder} />;
    case "shape":
      return (
        <div
          className="h-full w-full"
          style={{ background: el.fill, borderRadius: el.shape === "ellipse" ? "50%" : el.radius ? `${el.radius}cqh` : undefined }}
        />
      );
    case "icon": {
      const Icon = announcementIcon(el.icon);
      return (
        <div className="flex h-full w-full items-center justify-center rounded-full" style={{ background: el.circle }}>
          <Icon style={{ width: el.circle ? "58%" : "100%", height: el.circle ? "58%" : "100%" }} color={el.color} strokeWidth={2} />
        </div>
      );
    }
  }
}

/** A whole canvas slide (over the theme background, which SlideView draws). */
export function CanvasSlide({ elements, theme }: { elements: CanvasElement[]; theme: Theme }) {
  return (
    <div className="absolute inset-0">
      {elements.map((el) => (
        <div key={el.id} className="absolute" style={boxStyle(el)}>
          <CanvasElementView el={el} theme={theme} />
        </div>
      ))}
    </div>
  );
}
