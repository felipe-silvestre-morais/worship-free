import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { SlideView } from "../components/SlideView";
import { isTauri, type OutputState } from "../lib/bridge";
import type { FollowState } from "../lib/followWords";
import { presenter } from "../lib/presenter";
import { useT } from "../i18n/react";

/** What the congregation sees right now (respects freeze), kept by App for the full-screen view. */
export const liveOutput = createStore<{ state?: OutputState; follow?: FollowState }>(() => ({}));

/**
 * Full screen on this monitor. In the desktop app the window itself goes full screen (the
 * webviews don't all support the HTML full-screen API); in a browser, the page asks for it,
 * which must happen from a click or key press.
 */
export async function enterFullscreen(): Promise<void> {
  try {
    if (isTauri()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(true);
    } else if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
  } catch {
    // Not allowed or not supported: the overlay still covers the whole window.
  }
}

export function exitFullscreen() {
  if (isTauri()) {
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().setFullscreen(false)).catch(() => undefined);
  } else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

/**
 * Presents on this monitor: the live slide over the whole window, in full screen.
 * Leaving full screen (Esc) closes it. A click goes to the next slide, a right-click back.
 */
export function FullscreenOutput({ onClose }: { onClose: () => void }) {
  const { state, follow } = useStore(liveOutput);
  const [hint, setHint] = useState(true);
  const t = useT();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    // In a browser, leaving full screen (Esc) closes it. In the desktop app, Esc reaches the
    // presenter shortcuts instead, which stop presenting.
    const onChange = () => {
      if (!document.fullscreenElement && !isTauri()) onCloseRef.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    const timer = setTimeout(() => setHint(false), 4000);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] cursor-none bg-black"
      onClick={() => presenter.getState().nextSlide()}
      onContextMenu={(e) => {
        e.preventDefault();
        presenter.getState().prevSlide();
      }}
      role="presentation"
    >
      <SlideView slide={state?.slide} screen={state?.screen} theme={state?.theme} logo={state?.logo} shownAt={state?.shownAt} follow={follow} live />
      {hint && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
          <div className="rounded-lg bg-black/75 px-4 py-2 text-sm text-white/90">{t("output.fullscreenHint")}</div>
        </div>
      )}
    </div>
  );
}
