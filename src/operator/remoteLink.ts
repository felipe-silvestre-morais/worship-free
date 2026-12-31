import { useEffect } from "react";
import { createStore } from "zustand/vanilla";
import { isTauri } from "../lib/bridge";
import { runAction, type ActionHandlers } from "../lib/keys";
import { presenter } from "../lib/presenter";
import { buildTimeline } from "../lib/musicTimeline";
import { remoteSlide, type RemoteCommand, type RemoteState } from "../lib/remote";
import { phonePage } from "../remote/phonePage";
import type { Lang } from "../i18n/core";
import { activePlaylist, useAppStore } from "./appStore";
import { musicPlayer, type PlayRequest } from "./musicPlayer";
import { describe } from "./PlaylistPanel";

/** Whether the local server offers the phone remote, and how many phones are connected. */
export const remoteStatus = createStore<{ available: boolean; phones: number }>(() => ({ available: false, phones: 0 }));

/** The music of the song on screen, if it has any that can be played. */
function currentMusic(): PlayRequest | undefined {
  const itemId = presenter.getState().current()?.key.split(":")[0];
  const app = useAppStore.getState();
  const item = activePlaylist(app).items.find((i) => i.id === itemId);
  if (item?.kind !== "song") return undefined;
  const song = app.songs.find((s) => s.id === item.songId);
  if (!song?.music || !buildTimeline(song, item.id, item.arrangement).ok) return undefined;
  return { itemId: item.id, song, arrangement: item.arrangement, speed: item.musicSpeed ?? 1 };
}

/** Playing, or about to. */
function musicIsOn(itemId: string): boolean {
  const { status, itemId: current } = musicPlayer.store.getState();
  return current === itemId && (status === "playing" || status === "loading");
}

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
  const music = currentMusic();
  return {
    playlist: playlist.name,
    index: p.index,
    total: p.slides.length,
    screen: p.screen,
    frozen: p.frozen,
    music: music && { playing: musicIsOn(music.itemId) },
    current: current && { ...remoteSlide(current), item: itemTitle(current.key) },
    next: next && { ...remoteSlide(next), item: itemTitle(next.key) },
    items: p.itemStarts.map((start) => ({ title: itemTitle(p.slides[start]?.key ?? ""), start })),
  };
}

/** Run a phone button press in this window. */
function runCommand(command: RemoteCommand, handlers: ActionHandlers) {
  if (command.action === "goto") presenter.getState().goTo(command.index);
  else if (command.action === "music") {
    const music = currentMusic();
    if (!music) return;
    if (musicIsOn(music.itemId)) musicPlayer.pause();
    else void musicPlayer.play(music);
  } else runAction(command.action, presenter, handlers);
}

/** Call `push` when the music starts, pauses or stops (not each time its position moves on). */
const onMusicChange = (push: () => void) =>
  musicPlayer.store.subscribe((s, prev) => (s.status !== prev.status || s.itemId !== prev.itemId) && push());

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

/**
 * Connect this window to the phone remote: phone button presses drive the presenter, and every
 * change on screen goes back to the phones. In the desktop app the server is built in
 * (src-tauri/src/remote.rs); in a browser it is part of the dev server (src/remote/plugin.ts).
 */
export function useRemoteLink(handlers: ActionHandlers) {
  useEffect(() => (isTauri() ? linkDesktop(handlers) : linkDevServer(handlers)), [handlers]);
}

function linkDesktop(handlers: ActionHandlers): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = "";
  let closed = false;
  const unlisten: (() => void)[] = [];

  const push = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const state = JSON.stringify(remoteState());
      if (state === last) return;
      last = state;
      void invoke("remote_state", { state }).catch(() => {});
    }, 60);
  };

  remoteStatus.setState({ available: true });
  // The phone pages are in the operator's language; sent again when it changes.
  const sendPages = (lang: Lang) => void invoke("remote_pages", { ok: phonePage(true, lang), gone: phonePage(false, lang) }).catch(() => {});
  sendPages(useAppStore.getState().language);
  const offLang = useAppStore.subscribe((s, prev) => s.language !== prev.language && sendPages(s.language));
  const sendPin = (pin: string) => void invoke("remote_pin", { pin }).catch(() => {});
  sendPin(useAppStore.getState().remotePin);
  const offPin = useAppStore.subscribe((s, prev) => s.remotePin !== prev.remotePin && sendPin(s.remotePin));
  void import("@tauri-apps/api/event").then(async ({ listen }) => {
    const offs = await Promise.all([
      listen<RemoteCommand>("remote://command", (e) => runCommand(e.payload, handlers)),
      listen<number>("remote://phones", (e) => {
        remoteStatus.setState({ phones: e.payload });
        last = "";
        push();
      }),
    ]);
    if (closed) offs.forEach((off) => off());
    else unlisten.push(...offs);
  });

  push();
  const offPresenter = presenter.subscribe(push);
  const offApp = useAppStore.subscribe(push);
  const offMusic = onMusicChange(push);
  return () => {
    closed = true;
    clearTimeout(timer);
    unlisten.forEach((off) => off());
    offPresenter();
    offApp();
    offMusic();
    offPin();
    offLang();
  };
}

function linkDevServer(handlers: ActionHandlers): () => void {
  {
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
    const sendPin = (pin: string) =>
      void fetch("/__remote/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) }).catch(() => {});
    const offPin = useAppStore.subscribe((s, prev) => s.remotePin !== prev.remotePin && sendPin(s.remotePin));
    events.addEventListener("open", () => {
      sendPin(useAppStore.getState().remotePin);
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
    events.addEventListener("command", (e) => runCommand(JSON.parse((e as MessageEvent).data) as RemoteCommand, handlers));

    const offPresenter = presenter.subscribe(push);
    const offApp = useAppStore.subscribe(push);
    const offMusic = onMusicChange(push);
    return () => {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener("focus", claim);
      window.removeEventListener("pointerdown", claim, true);
      window.removeEventListener("keydown", claim, true);
      events.close();
      offPresenter();
      offApp();
      offMusic();
      offPin();
    };
  }
}

export interface RemoteInfo {
  enabled: boolean;
  urls: string[];
  qr: string[];
  phones: number;
}

export async function fetchRemoteInfo(): Promise<RemoteInfo | null> {
  try {
    if (isTauri()) {
      const info = await invoke<Omit<RemoteInfo, "qr">>("remote_info");
      const QRCode = (await import("qrcode")).default;
      const qr = await Promise.all(info.urls.map((u) => QRCode.toString(u, { type: "svg", margin: 1, errorCorrectionLevel: "M" })));
      return { ...info, qr };
    }
    const r = await fetch("/__remote/info");
    return r.ok ? ((await r.json()) as RemoteInfo) : null;
  } catch {
    return null;
  }
}

/** Turn the remote on or off, or make a new link. Throws if it can't start. */
export async function changeRemote(settings: { enabled?: boolean; newLink?: boolean }): Promise<void> {
  if (isTauri()) {
    await invoke("remote_settings", settings);
    return;
  }
  await fetch("/__remote/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
}
