import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../styles.css";
import { SlideView } from "../components/SlideView";
import type { FollowState } from "../lib/followWords";
import { isTauri, publish, subscribe, type OutputState } from "../lib/bridge";
import { actionForKey, shouldIgnoreKey } from "../lib/keys";
import { setLanguage } from "../i18n/core";
import { useT } from "../i18n/react";

/** The projector window: renders whatever the operator window last sent. */
function OutputApp() {
  const [state, setState] = useState<OutputState | undefined>();
  const [follow, setFollow] = useState<FollowState | undefined>();
  const [showHint, setShowHint] = useState(!isTauri());
  const t = useT();

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    subscribe((message) => {
      if (message.type === "state") {
        if (message.state.language) setLanguage(message.state.language);
        setState(message.state);
      }
      if (message.type === "follow") setFollow(message.follow);
    }).then((fn) => {
      if (cancelled) fn();
      else unsubscribe = fn;
      // Ask the operator window for the current slide (we may have opened mid-service).
      void publish({ type: "ready" });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  // Keys pressed here (keyboard or clicker focused on the projector) are sent to the operator.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreKey(event)) return;
      const action = actionForKey(event.key);
      if (!action || action === "start") return;
      event.preventDefault();
      void publish({ type: "command", action });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Double-click toggles full screen (the window itself in the desktop app, the page in a browser).
  const toggleFullscreen = async () => {
    setShowHint(false);
    if (isTauri()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      await win.setFullscreen(!(await win.isFullscreen())).catch(() => undefined);
    } else if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  useEffect(() => {
    if (!showHint) return;
    const timer = setTimeout(() => setShowHint(false), 6000);
    return () => clearTimeout(timer);
  }, [showHint]);

  return (
    <div className="relative h-screen w-screen" onDoubleClick={() => void toggleFullscreen()}>
      {state ? (
        <SlideView slide={state.slide} screen={state.screen} theme={state.theme} logo={state.logo} shownAt={state.shownAt} follow={follow} live />
      ) : (
        <div className="h-full w-full bg-black" />
      )}
      {showHint && (
        <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
          <div className="rounded bg-black/70 px-4 py-2 text-sm text-white/80">
            {t("output.hint")}
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OutputApp />
  </StrictMode>,
);
