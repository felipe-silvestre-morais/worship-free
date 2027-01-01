import {
  CircleHelp,
  Heart,
  PanelLeftOpen,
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
import { useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "../components/ui";
import { useT } from "../i18n/react";
import { useUiTheme } from "./uiTheme";
import { publish, subscribe, type OutputState } from "../lib/bridge";
import { countdownEndsAt } from "../lib/countdown";
import { runAction } from "../lib/keys";
import { closeOutputWindow, openOutputWindow } from "../lib/outputWindow";
import { presenter } from "../lib/presenter";
import { LINES_PER_SLIDE } from "../lib/lyricFit";
import { buildPlaylistSlides } from "../lib/slides";
import { resolveThemeId } from "../lib/themes";
import { getLanguage } from "../i18n/core";
import type { Song } from "../lib/types";
import { activePlaylist, useAppStore } from "./appStore";
import {
  enterFullscreen,
  exitFullscreen,
  FullscreenOutput,
  liveOutput,
} from "./FullscreenOutput";
import { followForOutput } from "./followOutput";
import { HelpDialog } from "./HelpDialog";
import { GuideDialog } from "./GuideDialog";
import { ItemEditor, type ItemEditRequest } from "./ItemEditor";
import { RemoteDialog } from "./RemoteDialog";
import { remoteStatus, useRemoteLink } from "./remoteLink";
import { useStore } from "zustand";
import { TemplatesDialog } from "./TemplatesDialog";
import { LibraryPanel } from "./LibraryPanel";
import { PlaylistPanel } from "./PlaylistPanel";
import { musicPlayer } from "./musicPlayer";
import { PreviewPanel } from "./PreviewPanel";
import { SettingsDialog, type SettingsTab } from "./SettingsDialog";
import { BusyOverlay, ImportDialog } from "./PackDialogs";
import { watchOpenedPacks } from "./packFiles";
import { saveStatus, startedFresh } from "./storage";
import { TourOverlay } from "./tour/TourOverlay";
import { tourSeen, tourUi, useTour } from "./tour/tourStore";
import { SongEditor } from "./SongEditor";
import { useKeyboardNav } from "./useKeyboardNav";
import { lookFor } from "./useSlideLook";

type Dialog =
  | { type: "song"; song: Song | undefined }
  | { type: "item"; request: ItemEditRequest }
  | { type: "templates" }
  | { type: "remote" }
  | { type: "settings"; tab?: SettingsTab }
  | { type: "help" }
  | { type: "guide" };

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
    language: getLanguage(),
  };
}

export function App() {
  const songs = useAppStore((s) => s.songs);
  const playlist = useAppStore(activePlaylist);
  const themes = useAppStore((s) => s.themes);
  const church = useAppStore((s) => s.church);
  const [presenting, setPresenting] = useState(false);
  // The library column can be folded away once the service is built.
  const [libraryOpen, setLibraryOpen] = useState(() => {
    try {
      return localStorage.getItem("worshipfree.library-open") !== "no";
    } catch {
      return true;
    }
  });
  const showLibrary = (open: boolean) => {
    setLibraryOpen(open);
    try {
      localStorage.setItem("worshipfree.library-open", open ? "yes" : "no");
    } catch {
      // Not remembered, that's all.
    }
  };
  /** Presenting full screen on this monitor instead of (or as well as) a projector window. */
  const [fullscreen, setFullscreen] = useState(false);
  const live = presenting || fullscreen;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [uiTheme, setUiTheme] = useUiTheme();
  const saveError = useStore(saveStatus, (s) => s.error);
  const t = useT();
  const language = useAppStore((s) => s.language);

  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const built = useMemo(
    () =>
      buildPlaylistSlides(playlist, songs, {
        maxLines: LINES_PER_SLIDE,
        ccliLicence: church.ccliLicence,
        themeIdFor: (item, song) =>
          resolveThemeId({ item, song, playlist, church }, themes),
      }),
    // The language too: slides without a title are named in it ("Offering", "Scripture"…).
    [playlist, songs, themes, church, language],
  );

  // Rebuild slides whenever the playlist, a song, a theme or the church settings change.
  useEffect(() => {
    presenter.getState().load(built.slides, built.itemStarts);
  }, [built]);

  // A .wfpack double-clicked in Explorer or Finder opens the import preview.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let alive = true;
    void watchOpenedPacks().then((s) => (alive ? (stop = s) : s()));
    return () => {
      alive = false;
      stop?.();
    };
  }, []);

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
    const sendFollow = (force = false) => {
      const next = followForOutput({
        follow: musicPlayer.store.getState().follow,
        frozen: presenter.getState().frozen,
        last: liveOutput.getState().follow,
        now: Date.now(),
      });
      if (next.send) liveOutput.setState({ follow: next.follow });
      if (next.send || force) void publish({ type: "follow", follow: next.follow });
    };

    send();
    sendFollow();
    const unsubscribePresenter = presenter.subscribe(() => {
      send();
      sendFollow();
    });
    const unsubscribeMusic = musicPlayer.store.subscribe(() => sendFollow());
    const unsubscribeApp = useAppStore.subscribe(() => send());
    let unsubscribeBridge: (() => void) | undefined;
    let cancelled = false;
    subscribe((message) => {
      if (message.type === "ready") {
        send(true);
        sendFollow(true);
      }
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
      unsubscribeMusic();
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
      if ((slide?.kind !== "countdown" && slide?.kind !== "servicestart") || !config || config.advance === false)
        return;
      // The end text slide of a service start with no countdown "ends" as soon as it is shown.
      const endsAt = slide.finale ? p.shownAt + 1 : countdownEndsAt(config, p.shownAt);
      if (endsAt <= p.shownAt) return; // the time had already passed when it was shown
      const { key } = slide;
      const shownAt = p.shownAt;
      // With end text: about 1.5 s for it to grow in, then 5 s on screen.
      const hold = config.endText ? 6500 : 700;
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

  // The guided tour: it starts by itself the first time the app is opened, and the steps can
  // ask for a dialog or the library to be shown (nothing is saved while it does).
  const startTour = useTour((s) => s.start);
  const tourStep = useTour(tourUi);
  const tourOpened = useRef(false);
  useEffect(() => {
    if (!startedFresh() || tourSeen()) return;
    const timer = setTimeout(() => startTour(), 700);
    return () => clearTimeout(timer);
  }, [startTour]);
  useEffect(() => {
    if (tourStep?.dialog === "song") {
      tourOpened.current = true;
      setDialog({ type: "song", song: undefined });
    } else if (tourOpened.current) {
      tourOpened.current = false;
      setDialog((d) => (d?.type === "song" ? null : d));
    }
    if (tourStep?.showLibrary) setLibraryOpen(true);
  }, [tourStep]);

  return (
    <div className="flex h-full flex-col">
      {saveError && (
        <div role="alert" className="shrink-0 bg-red-600 px-4 py-1.5 text-sm font-semibold text-white">
          {t("app.saveFailed", { error: saveError })}
        </div>
      )}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2.5">
          <img src="./icon-96.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0" draggable={false} />
          <h1 className="font-serif text-[20px] font-semibold tracking-[-0.01em] text-ink">
            WorshipFree
          </h1>
          {church.name && (
            <span className="hidden truncate text-sm text-ink-3 lg:inline">
              {t("app.forChurch", { church: church.name })}
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Segmented
            ariaLabel={t("app.appearance")}
            size="sm"
            value={uiTheme}
            onChange={setUiTheme}
            options={[
              { value: "light", label: <Sun size={14} />, title: t("app.light") },
              { value: "dark", label: <Moon size={14} />, title: t("app.dark") },
              {
                value: "system",
                label: <Monitor size={14} />,
                title: t("app.matchComputer"),
              },
            ]}
          />
          <button className="btn btn-ghost" onClick={() => setDialog({ type: "guide" })} title={t("app.guideTitle")} data-tour="guide">
            <CircleHelp size={16} /> <span className="hidden md:inline">{t("app.guide")}</span>
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => setDialog({ type: "help" })}
            title={t("app.shortcutsTitle")}
          >
            <Keyboard size={16} />{" "}
            <span className="hidden md:inline">{t("app.shortcuts")}</span>
          </button>
          <button
            className="btn btn-ghost relative"
            data-tour="remote"
            onClick={() => setDialog({ type: "remote" })}
            title={phones > 0 ? t("app.phonesConnected", { count: phones }) : t("app.remoteTitle")}
          >
            <Smartphone size={16} />{" "}
            <span className="hidden md:inline">{t("app.remote")}</span>
            {phones > 0 && (
              <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-ink">
                {phones}
              </span>
            )}
          </button>
          <button
            className="btn btn-ghost"
            data-tour="settings"
            onClick={() => setDialog({ type: "settings" })}
          >
            <Settings2 size={16} />{" "}
            <span className="hidden md:inline">{t("app.settings")}</span>
          </button>
          <button
            className="btn btn-ghost text-rose-500 hover:text-rose-600"
            onClick={() => setDialog({ type: "settings", tab: "donate" })}
            title={t("app.donateTitle")}
          >
            <Heart size={16} />{" "}
            <span className="hidden lg:inline">{t("app.donate")}</span>
          </button>
          <span className="mx-1 h-6 w-px bg-line" aria-hidden />
          {live ? (
            <div className="flex items-center gap-2" data-tour="present">
              <span className="flex h-8 items-center gap-2 rounded-md bg-live/12 px-3 text-sm font-bold text-live">
                <span
                  className="tally h-2 w-2 rounded-full bg-live"
                  aria-hidden
                />{" "}
                {t("app.live")}
              </span>
              <button
                className="btn"
                onClick={handlers.onStop}
                title={t("app.stopTitle")}
              >
                <Square size={13} fill="currentColor" /> {t("app.stop")}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2" data-tour="present">
              <button
                className="btn h-9"
                onClick={presentHere}
                disabled={built.slides.length === 0}
                title={t("app.thisScreenTitle")}
              >
                <Maximize size={15} />{" "}
                <span className="hidden md:inline">{t("app.thisScreen")}</span>
              </button>
              <button
                className="btn btn-primary h-9 px-4"
                onClick={handlers.onStart}
                disabled={built.slides.length === 0}
                title={
                  built.slides.length === 0
                    ? t("app.presentEmpty")
                    : t("app.presentTitle")
                }
              >
                <Play size={15} fill="currentColor" /> {t("app.present")}
              </button>
            </div>
          )}
        </div>
      </header>

      <main
        className={`grid min-h-0 flex-1 ${
          libraryOpen
            ? "grid-cols-[minmax(240px,0.9fr)_minmax(340px,1.15fr)_minmax(380px,1.35fr)]"
            : "grid-cols-[44px_minmax(340px,1.15fr)_minmax(380px,1.35fr)]"
        }`}
      >
        {libraryOpen ? (
          <LibraryPanel
            onEdit={(song) => setDialog({ type: "song", song })}
            onEditItem={(request) => setDialog({ type: "item", request })}
            onCollapse={() => showLibrary(false)}
          />
        ) : (
          <div className="flex flex-col items-center border-r border-line bg-surface pt-3">
            <button className="btn btn-ghost btn-icon" onClick={() => showLibrary(true)} title={t("library.expand")} aria-label={t("library.expand")}>
              <PanelLeftOpen size={18} />
            </button>
          </div>
        )}
        <PlaylistPanel
          songById={songById}
          onShowItem={showItem}
          onEditItem={(request) => setDialog({ type: "item", request })}
          onEditSong={(song) => setDialog({ type: "song", song })}
          onTemplates={() => setDialog({ type: "templates" })}
        />
        <PreviewPanel />
      </main>

      {dialog?.type === "song" && (
        <SongEditor key={dialog.song?.id} song={dialog.song} onClose={close} onEdit={(song) => setDialog({ type: "song", song })} />
      )}
      {dialog?.type === "item" && <ItemEditor {...dialog.request} onClose={close} />}
      {dialog?.type === "templates" && <TemplatesDialog onClose={close} />}
      {dialog?.type === "remote" && <RemoteDialog onClose={close} />}
      {dialog?.type === "settings" && <SettingsDialog initialTab={dialog.tab} onClose={close} />}
      {dialog?.type === "help" && <HelpDialog onClose={close} />}
      {dialog?.type === "guide" && (
        <GuideDialog
          onClose={close}
          onTour={() => {
            close();
            startTour();
          }}
        />
      )}
      <TourOverlay />
      <ImportDialog />
      <BusyOverlay />
      {fullscreen && <FullscreenOutput onClose={() => setFullscreen(false)} />}
    </div>
  );
}
