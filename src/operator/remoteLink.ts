import { useEffect } from "react";
import { createStore } from "zustand/vanilla";
import { isTauri } from "../lib/bridge";
import { runAction, type ActionHandlers } from "../lib/keys";
import { presenter } from "../lib/presenter";
import { remoteSlide, type RemoteCommand, type RemoteState } from "../lib/remote";
import { activePlaylist, useAppStore } from "./appStore";
import { describe } from "./PlaylistPanel";

/** Whether the local server offers the phone remote, and how many phones are connected. */
export const remoteStatus = createStore<{ available: boolean; phones: number }>(() => ({ available: false, phones: 0 }));

/** What the phone shows, from the presenter and the active playlist. */
export function remoteState(): RemoteState {
  const p = presenter.getState();
  const app = useAppStore.getState();
  const playlist = activePlaylist(app);
  const songs = new Map(app.songs.map((s) => [s.id, s]));
  const itemTitle = (key: string) => {
    const item = playlist.items.find((i) => i.id === key.split(":")[0]);
    return item ? describe(item, item.kind === "song" ? songs.get(item.songId) : undefined) : "";
  };
  const current = p.slides[p.index];
  const next = p.slides[p.index + 1];
  return {
    playlist: playlist.name,
    index: p.index,
    total: p.slides.length,
    screen: p.screen,
    frozen: p.frozen,
    current: current && { ...remoteSlide(current), item: itemTitle(current.key) },
    next: next && { ...remoteSlide(next), item: itemTitle(next.key) },
    items: p.itemStarts.map((start) => ({ title: itemTitle(p.slides[start]?.key ?? ""), start })),
  };
}

/**
 * Connect this window to the phone remote server: phone button presses drive the presenter,
 * and every change on screen goes back to the phones. Does nothing in the desktop app for now
 * (the remote server runs with the browser version).
 */
export function useRemoteLink(handlers: ActionHandlers) {
  useEffect(() => {
    if (isTauri()) return;
    // Each window has its own id. With more than one WorshipFree window open, phones control
    // the one used last (clicked, typed in or switched to).
    const id = crypto.randomUUID();
    let closed = false;
    let lead = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";

    const push = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!lead || !remoteStatus.getState().available) return;
        const body = JSON.stringify(remoteState());
        if (body === last) return;
        last = body;
        void fetch(`/__remote/state?id=${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
      }, 60);
    };

    let lastClaim = 0;
    const claim = () => {
      if (lead || Date.now() - lastClaim < 1000 || !remoteStatus.getState().available) return;
      lastClaim = Date.now();
      void fetch(`/__remote/claim?id=${id}`, { method: "POST" }).catch(() => {});
    };
    window.addEventListener("focus", claim);
    window.addEventListener("pointerdown", claim, true);
    window.addEventListener("keydown", claim, true);

    const events = new EventSource(`/__remote/commands?id=${id}`);
    events.addEventListener("lead", (e) => {
      lead = (e as MessageEvent).data === "true";
      last = "";
      push();
    });
    events.addEventListener("open", () => {
      remoteStatus.setState({ available: true });
      last = "";
      push();
    });
    events.addEventListener("error", () => {
      if (!closed) remoteStatus.setState({ available: events.readyState !== EventSource.CLOSED && remoteStatus.getState().available });
    });
    events.addEventListener("phones", (e) => {
      remoteStatus.setState({ phones: Number((e as MessageEvent).data) || 0 });
      last = "";
      push();
    });
    events.addEventListener("command", (e) => {
      const command = JSON.parse((e as MessageEvent).data) as RemoteCommand;
      if (command.action === "goto") presenter.getState().goTo(command.index);
      else runAction(command.action, presenter, handlers);
    });

    const offPresenter = presenter.subscribe(push);
    const offApp = useAppStore.subscribe(push);
    return () => {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener("focus", claim);
      window.removeEventListener("pointerdown", claim, true);
      window.removeEventListener("keydown", claim, true);
      events.close();
      offPresenter();
      offApp();
    };
  }, [handlers]);
}

export interface RemoteInfo {
  enabled: boolean;
  urls: string[];
  qr: string[];
  phones: number;
}

export async function fetchRemoteInfo(): Promise<RemoteInfo | null> {
  try {
    const r = await fetch("/__remote/info");
    return r.ok ? ((await r.json()) as RemoteInfo) : null;
  } catch {
    return null;
  }
}

export async function changeRemote(settings: { enabled?: boolean; newLink?: boolean }): Promise<void> {
  await fetch("/__remote/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
}
