import { describe, expect, it } from "vitest";
import { canvasText, LAYOUTS, legacyToCanvas, moveLayer, resizeRect, snapMove, textBox, withAlpha } from "./canvas";
import { buildPlaylistSlides } from "./slides";

describe("snapMove", () => {
  it("snaps the centre to the middle of the slide and reports a guide", () => {
    const r = snapMove({ x: 29.4, y: 10, w: 40, h: 20 }, []);
    expect(r.x).toBeCloseTo(30);
    expect(r.guides.v).toEqual([50]);
  });

  it("lines up with another box's edge", () => {
    const r = snapMove({ x: 20.8, y: 70.5, w: 10, h: 10 }, [{ x: 21, y: 30, w: 30, h: 20 }]);
    expect(r.x).toBeCloseTo(21);
  });

  it("leaves boxes alone when nothing is near", () => {
    const r = snapMove({ x: 12, y: 17, w: 13, h: 9 }, []);
    expect(r).toEqual({ x: 12, y: 17, guides: { v: [], h: [] } });
  });
});

describe("resizeRect", () => {
  const start = { x: 10, y: 10, w: 40, h: 20 };

  it("moves only the dragged edges", () => {
    expect(resizeRect(start, "e", 7, 99).rect).toEqual({ x: 10, y: 10, w: 47, h: 20 });
    expect(resizeRect(start, "nw", 3, 2).rect).toEqual({ x: 13, y: 12, w: 37, h: 18 });
  });

  it("never goes below the minimum size", () => {
    expect(resizeRect(start, "w", 100, 0).rect.w).toBe(2);
  });

  it("keeps proportions from a corner when asked", () => {
    const { rect } = resizeRect(start, "se", 20, 0, { keepAspect: true });
    expect(rect.w / rect.h).toBeCloseTo(2);
  });
});

describe("moveLayer", () => {
  const els = ["a", "b", "c"].map((id) => textBox({ id }));
  it("brings forward and to the front", () => {
    expect(moveLayer(els, "a", "forward").map((e) => e.id)).toEqual(["b", "a", "c"]);
    expect(moveLayer(els, "a", "front").map((e) => e.id)).toEqual(["b", "c", "a"]);
    expect(moveLayer(els, "c", "back").map((e) => e.id)).toEqual(["c", "a", "b"]);
  });
});

describe("canvas slides", () => {
  it("every layout makes valid boxes inside the slide", () => {
    for (const layout of LAYOUTS)
      for (const e of layout.make()) {
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.x + e.w).toBeLessThanOrEqual(100);
        expect(e.y + e.h).toBeLessThanOrEqual(100);
      }
  });

  it("converts an old text slide with a picture on the right", () => {
    const els = legacyToCanvas({
      kind: "text",
      id: "t",
      title: "Welcome",
      body: "Hello\n---\nMore",
      layout: { align: "left", valign: "middle", scale: 1, imageId: "img", imagePosition: "right", imageFit: "cover", imageDim: 0.5, panel: false },
    });
    expect(els.map((e) => e.type)).toEqual(["image", "text", "text"]);
    expect(els[0]).toMatchObject({ mediaId: "img", x: 56 });
    expect(canvasText(els)).toBe("Welcome\nHello\nMore");
  });

  it("builds one slide from a canvas item", () => {
    const elements = LAYOUTS[0].make();
    const { slides } = buildPlaylistSlides({ id: "p", name: "", items: [{ kind: "text", id: "t", title: "Notices", body: "", canvas: { elements } }] }, []);
    expect(slides).toHaveLength(1);
    expect(slides[0]).toMatchObject({ kind: "text", label: "Notices", canvas: elements });
  });

  it("withAlpha turns hex into rgba", () => {
    expect(withAlpha("#ff0080", 0.5)).toBe("rgba(255, 0, 128, 0.5)");
  });
});
