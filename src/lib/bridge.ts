import type { Lang } from "../i18n/core";
import type { FollowState } from "./followWords";
import type { PresenterAction } from "./keys";
import type { ScreenMode } from "./presenter";
import type { LogoSettings, ResolvedSlide, Theme } from "./types";

// Messages between the operator window and the output window.
// The operator owns all presentation state and sends the output a ready-to-render snapshot,
// so the output window stays tiny and robust (PRODUCT_PLAN.md §11.2).
// The output window can send key presses back (for a clicker or keyboard plugged into it).

export interface OutputState {
  slide: ResolvedSlide | undefined;
  screen: ScreenMode;
  theme: Theme;
  logo: LogoSettings;
  /** When the slide was shown (epoch ms), for countdowns. */
  shownAt: number;
  /** The operator's language, so the projector window's few words match. */
  language?: Lang;
}

export type BridgeMessage =
  | { type: "state"; state: OutputState }
  /** The words being sung. On its own, so that slides and videos are not sent again every second. */
  | { type: "follow"; follow?: FollowState }
  | { type: "ready" }
  | { type: "command"; action: PresenterAction };

const EVENT = "worshipfree://bridge";

export const isTauri = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let channel: BroadcastChannel | undefined;
const browserChannel = () => (channel ??= new BroadcastChannel("worshipfree-bridge"));

export async function publish(message: BridgeMessage): Promise<void> {
  if (isTauri()) {
    const { emit } = await import("@tauri-apps/api/event");
    await emit(EVENT, message);
  } else {
    browserChannel().postMessage(message);
  }
}

/** Listen for messages from other windows. Returns an unsubscribe function. */
export async function subscribe(handler: (message: BridgeMessage) => void): Promise<() => void> {
  if (isTauri()) {
    const { listen } = await import("@tauri-apps/api/event");
    return listen<BridgeMessage>(EVENT, (event) => handler(event.payload));
  }
  const ch = browserChannel();
  const onMessage = (event: MessageEvent<BridgeMessage>) => handler(event.data);
  ch.addEventListener("message", onMessage);
  return () => ch.removeEventListener("message", onMessage);
}
