import {
  Church,
  Keyboard,
  Maximize,
  Monitor,
  Moon,
  Play,
  Settings2,
  Smartphone,
  Square,
  Sun,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Segmented } from "../components/ui";
import { useUiTheme } from "./uiTheme";
import { publish, subscribe, type OutputState } from "../lib/bridge";
import { countdownEndsAt } from "../lib/countdown";
import { runAction } from "../lib/keys";
import { closeOutputWindow, openOutputWindow } from "../lib/outputWindow";
import { presenter } from "../lib/presenter";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import type { Song } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import {
  enterFullscreen,
  exitFullscreen,
  FullscreenOutput,
  liveOutput,
} from "./FullscreenOutput";
import { HelpDialog } from "./HelpDialog";
import { ItemEditor, type ItemEditRequest } from "./ItemEditor";
import { RemoteDialog } from "./RemoteDialog";
import { remoteStatus, useRemoteLink } from "./remoteLink";
import { useStore } from "zustand";
import { TemplatesDialog } from "./TemplatesDialog";
import { LibraryPanel } from "./LibraryPanel";
import { PlaylistPanel } from "./PlaylistPanel";
import { PreviewPanel } from "./PreviewPanel";
import { SettingsDialog } from "./SettingsDialog";
import { SongEditor } from "./SongEditor";
import { useKeyboardNav } from "./useKeyboardNav";
import { lookFor } from "./useSlideLook";

/** Slides with more lines than this are split automatically. */
const MAX_LINES_PER_SLIDE = 8;

type Dialog =
  | { type: "song"; song: Song | undefined }
  | { type: "item"; request: ItemEditRequest }
  | { type: "templates" }
  | { type: "remote" }
  | { type: "settings" }
  | { type: "help" };

/** Snapshot of what the projector should show right now. */
function outputState(): OutputState {
  const p = presenter.getState();
  const { themes, church } = useAppStore.getState();
  const slide = p.current();
  return {
    slide,
    screen: p.screen,
    shownAt: p.shownAt,
    ...lookFor(slide, themes, church),
  };
}

export function App() {
  const songs = useAppStore((s) => s.songs);
  const playlist = useAppStore(activePlaylist);
  const themes = useAppStore((s) => s.themes);
  const church = useAppStore((s) => s.church);
  const [presenting, setPresenting] = useState(false);
  /** Presenting full screen on this monitor instead of (or as well as) a projector window. */
  const [fullscreen, setFullscreen] = useState(false);
  const live = presenting || fullscreen;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [uiTheme, setUiTheme] = useUiTheme();

  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const built = useMemo(
    () =>
      buildPlaylistSlides(playlist, songs, {
        maxLines: MAX_LINES_PER_SLIDE,
        ccliLicence: church.ccliLicence,
        themeIdFor: (item, song) =>
          resolveThemeId({ item, song, playlist, church }, themes),
      }),
    [playlist, songs, themes, church],
  );

  // Rebuild slides whenever the playlist, a song, a theme or the church settings change.
  useEffect(() => {
    presenter.getState().load(built.slides, built.itemStarts);
  }, [built]);

  const handlers = useMemo(
    () => ({
      onStart: () => {
        setPresenting(true);
        void openOutputWindow();
      },
      onStop: () => {
        setPresenting(false);
        setFullscreen(false);
        exitFullscreen();
        void closeOutputWindow();
      },
      onHelp: () => setDialog({ type: "help" }),
    }),
    [],
  );
  useKeyboardNav(presenter, handlers, dialog === null);
  useRemoteLink(handlers);
  const phones = useStore(remoteStatus, (s) => s.phones);

  // Keep the output window in sync. While frozen, the projector keeps the last thing sent.
  useEffect(() => {
    let lastSent: OutputState | undefined;
    const send = (force = false) => {
      if (presenter.getState().frozen && lastSent && !force) return;
      if (!presenter.getState().frozen || !lastSent) lastSent = outputState();
      liveOutput.setState({ state: lastSent });
      void publish({ type: "state", state: lastSent });
    };

    send();
    const unsubscribePresenter = presenter.subscribe(() => send());
    const unsubscribeApp = useAppStore.subscribe(() => send());
    let unsubscribeBridge: (() => void) | undefined;
    let cancelled = false;
    subscribe((message) => {
      if (message.type === "ready") send(true);
      // Key presses in the projector window (e.g. a clicker) are handled here.
      if (message.type === "command")
        runAction(message.action, presenter, handlers);
    }).then((fn) => {
      if (cancelled) fn();
      else unsubscribeBridge = fn;
    });

    return () => {
      cancelled = true;
      unsubscribePresenter();
      unsubscribeApp();
      unsubscribeBridge?.();
    };
  }, [handlers]);

  // While presenting, a finished countdown moves on to the next slide by itself
  // (after a few seconds if it has text to show at the end).
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      const p = presenter.getState();
      const slide = p.current();
      const config = slide?.countdown;
      if (slide?.kind !== "countdown" || !config || config.advance === false)
        return;
      const endsAt = countdownEndsAt(config, p.shownAt);
      if (endsAt <= p.shownAt) return; // the time had already passed when it was shown
      const { key } = slide;
      const shownAt = p.shownAt;
      const hold = config.endText ? 5000 : 700;
      timer = setTimeout(
        () => {
          const now = presenter.getState();
          if (now.current()?.key === key && now.shownAt === shownAt)
            now.nextSlide();
        },
        Math.max(0, endsAt - Date.now()) + hold,
      );
    };
    schedule();
    const unsubscribe = presenter.subscribe((s, prev) => {
      if (
        s.index !== prev.index ||
        s.shownAt !== prev.shownAt ||
        s.slides !== prev.slides
      )
        schedule();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [live]);

  // Song history: a song counts as sung when one of its slides is shown while presenting.
  useEffect(() => {
    if (!live) return;
    const record = () => {
      const slide = presenter.getState().current();
      const p = presenter.getState();
      if (!slide || slide.kind !== "song" || p.screen !== "normal" || p.frozen) return;
      const itemId = slide.key.split(":")[0];
      const state = useAppStore.getState();
      const list = activePlaylist(state);
      const item = list.items.find((i) => i.id === itemId);
      if (item?.kind === "song") state.recordSongUse(item.songId, list.name);
    };
    record();
    return presenter.subscribe((s, prev) => {
      if (s.index !== prev.index || s.screen !== prev.screen || s.frozen !== prev.frozen || s.slides !== prev.slides) record();
    });
  }, [live]);

  const presentHere = () => {
    void enterFullscreen();
    setFullscreen(true);
  };

  const showItem = (itemId: string) => {
    const index = presenter
      .getState()
      .slides.findIndex((s) => s.key.startsWith(`${itemId}:`));
    if (index >= 0) presenter.getState().goTo(index);
  };

  const close = () => setDialog(null);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink">
            <Church size={18} strokeWidth={2.2} />
          </span>
          <h1 className="font-serif text-[20px] font-semibold tracking-[-0.01em] text-ink">
            WorshipFree
          </h1>
          {church.name && (
            <span className="hidden truncate text-sm text-ink-3 lg:inline">
              for {church.name}
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Segmented
            ariaLabel="Appearance"
            size="sm"
            value={uiTheme}
            onChange={setUiTheme}
            options={[
              { value: "light", label: <Sun size={14} />, title: "Light" },
              { value: "dark", label: <Moon size={14} />, title: "Dark" },
              {
                value: "system",
                label: <Monitor size={14} />,
                title: "Match my computer",
              },
            ]}
          />
          <button
            className="btn btn-ghost"
            onClick={() => setDialog({ type: "help" })}
            title="Keyboard shortcuts (?)"
          >
            <Keyboard size={16} />{" "}
            <span className="hidden md:inline">Shortcuts</span>
          </button>
          <button
            className="btn btn-ghost relative"
            onClick={() => setDialog({ type: "remote" })}
            title={phones > 0 ? `${phones} ${phones === 1 ? "phone" : "phones"} connected` : "Control the slides from a phone"}
          >
            <Smartphone size={16} />{" "}
            <span className="hidden md:inline">Phone remote</span>
            {phones > 0 && (
              <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-ink">
                {phones}
              </span>
            )}
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => setDialog({ type: "settings" })}
          >
            <Settings2 size={16} />{" "}
            <span className="hidden md:inline">Church & themes</span>
          </button>
          <span className="mx-1 h-6 w-px bg-line" aria-hidden />
          {live ? (
            <div className="flex items-center gap-2">
              <span className="flex h-8 items-center gap-2 rounded-md bg-live/12 px-3 text-sm font-bold text-live">
                <span
                  className="tally h-2 w-2 rounded-full bg-live"
                  aria-hidden
                />{" "}
                Live
              </span>
              <button
                className="btn"
                onClick={handlers.onStop}
                title="Stop presenting (Esc)"
              >
                <Square size={13} fill="currentColor" /> Stop
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                className="btn h-9"
                onClick={presentHere}
                disabled={built.slides.length === 0}
                title="Present full screen on this monitor (Esc to stop)"
              >
                <Maximize size={15} />{" "}
                <span className="hidden md:inline">This screen</span>
              </button>
              <button
                className="btn btn-primary h-9 px-4"
                onClick={handlers.onStart}
                disabled={built.slides.length === 0}
                title={
                  built.slides.length === 0
                    ? "Add something to the playlist first"
                    : "Open the projector window (F5)"
                }
              >
                <Play size={15} fill="currentColor" /> Present
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(240px,0.9fr)_minmax(340px,1.15fr)_minmax(380px,1.35fr)]">
        <LibraryPanel
          onEdit={(song) => setDialog({ type: "song", song })}
          onEditItem={(request) => setDialog({ type: "item", request })}
        />
        <PlaylistPanel
          songById={songById}
          onShowItem={showItem}
          onEditItem={(request) => setDialog({ type: "item", request })}
          onTemplates={() => setDialog({ type: "templates" })}
        />
        <PreviewPanel />
      </main>

      {dialog?.type === "song" && (
        <SongEditor song={dialog.song} onClose={close} />
      )}
      {dialog?.type === "item" && <ItemEditor {...dialog.request} onClose={close} />}
      {dialog?.type === "templates" && <TemplatesDialog onClose={close} />}
      {dialog?.type === "remote" && <RemoteDialog onClose={close} />}
      {dialog?.type === "settings" && <SettingsDialog onClose={close} />}
      {dialog?.type === "help" && <HelpDialog onClose={close} />}
      {fullscreen && <FullscreenOutput onClose={() => setFullscreen(false)} />}
    </div>
  );
}
