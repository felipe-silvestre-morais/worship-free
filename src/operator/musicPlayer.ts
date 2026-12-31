// Plays a song's music and moves the words with it.
//
// The words follow the track's real position, never a clock of their own, so a slow computer can't
// make them drift. The slide only moves when the music reaches the next change: if someone presses
// Next, the words stay where they put them until then.

import { createStore, type StoreApi } from "zustand/vanilla";
import type { FollowState } from "../lib/followWords";
import { getMediaBlob } from "../lib/media";
import { buildTimeline, cueAt, type MusicTimeline } from "../lib/musicTimeline";
import { encodeWav, mixPieces, type Decoded } from "../lib/musicTrack";
import { presenter as appPresenter, type PresenterState } from "../lib/presenter";
import type { Song } from "../lib/types";

export const MIN_SPEED = 0.85;
export const MAX_SPEED = 1.15;
/** How long the music takes to fade (ms): when another item is shown, and when Stop is pressed. */
const LEAVE_FADE = 2000;
const STOP_FADE = 400;
const TICK = 100;
/** How often (ms) the windows hear where the music is, if nothing else happens. */
const FOLLOW_EVERY = 1000;
const FADE_TICK = 40;
const SAMPLE_RATE = 44_100;
/** Limits on a package's files, so a damaged one can't use up the computer's memory. Real ones are about 1 MB or less. */
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_DECODED_SECONDS = 30 * 60;
const VOLUME_KEY = "worshipfree.music-volume";
const FOLLOW_KEY = "worshipfree.follow-words";

/** missing: a file isn't on this computer. failed: it can't be played. blocked: the computer wants a click first. */
export type MusicProblem = "missing" | "failed" | "blocked";

export interface MusicState {
  status: "idle" | "loading" | "playing" | "paused";
  /** The playlist item the state (or the problem) is about. */
  itemId?: string;
  position: number;
  duration: number;
  volume: number;
  /** Colour the words as they are sung, and count in each verse. */
  followWords: boolean;
  /** The words being sung, while there is music with word times. */
  follow?: FollowState;
  problem?: MusicProblem;
}

export interface PlayRequest {
  itemId: string;
  song: Song;
  arrangement?: string[];
  speed: number;
}

export interface PlayerAudio {
  currentTime: number;
  readonly duration: number;
  volume: number;
  playbackRate: number;
  readonly paused: boolean;
  readonly ended: boolean;
  play(): Promise<void>;
  pause(): void;
  dispose(): void;
  onended: (() => void) | null;
  /** Called a moment after the sound starts or stops, whoever asked for it. */
  onplay: (() => void) | null;
  onpause: (() => void) | null;
}

export interface MusicPlayer {
  store: StoreApi<MusicState>;
  /** Start from the beginning, or carry on if this item is paused. */
  play(request: PlayRequest): Promise<void>;
  pause(): void;
  stop(): void;
  setSpeed(speed: number): void;
  setVolume(volume: number): void;
  setFollowWords(on: boolean): void;
}

export class MusicMissingError extends Error {}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The slides of one item, words included: two orders can have the same number of slides. */
const slidesOf = (state: PresenterState, itemId: string) =>
  JSON.stringify(state.slides.filter((s) => s.key.startsWith(`${itemId}:`)).map((s) => [s.key, s.lines]));

const isShowing = (state: PresenterState, itemId: string) => !!state.slides[state.index]?.key.startsWith(`${itemId}:`);

const isCurrent = (state: PresenterState, { slideKey }: FollowState) => state.slides[state.index]?.key === slideKey;

export function createMusicPlayer({
  presenter,
  loadTrack,
}: {
  presenter: StoreApi<PresenterState>;
  /** Rejects with MusicMissingError if a file is absent. */
  loadTrack: (timeline: MusicTimeline) => Promise<PlayerAudio>;
}): MusicPlayer {
  const store = createStore<MusicState>(() => ({ status: "idle", position: 0, duration: 0, volume: savedVolume(), followWords: savedFollowWords() }));

  interface Session {
    itemId: string;
    slides: string;
    timeline: MusicTimeline;
    speed: number;
    audio?: PlayerAudio;
    /** The last slide change the music made (its place in the timeline). */
    cue?: number;
    /** The app wants sound now. If the audio says otherwise, something else on the computer did it. */
    wanted: boolean;
    timer?: ReturnType<typeof setInterval>;
    fading?: boolean;
  }
  /** What is loading, playing or paused. Anything that finds itself no longer current gives up. */
  let session: Session | undefined;

  /** Silence now, and forget the track. */
  const end = (problem?: MusicProblem) => {
    const ended = session;
    session = undefined;
    clearInterval(ended?.timer);
    if (ended?.audio) {
      ended.audio.onended = ended.audio.onplay = ended.audio.onpause = null;
      ended.audio.dispose();
    }
    store.setState({ status: "idle", position: 0, follow: undefined, problem });
  };

  const fadeOut = (s: Session, ms: number) => {
    const audio = s.audio!;
    clearInterval(s.timer);
    s.fading = true;
    const from = audio.volume;
    const startedAt = Date.now();
    s.timer = setInterval(() => {
      const left = 1 - (Date.now() - startedAt) / ms;
      if (left <= 0) end();
      else audio.volume = from * left;
    }, FADE_TICK);
  };

  /** Say which words are being sung, and where the music is now. */
  const tell = (s: Session) => {
    const slideKey = s.cue === undefined ? undefined : s.timeline.cues[s.cue]?.slideKey;
    const sung = slideKey && store.getState().followWords ? s.timeline.slides.get(slideKey) : undefined;
    const follow = sung && { ...sung, slideKey: slideKey!, position: s.audio!.currentTime, sentAt: Date.now(), speed: s.speed, playing: s.wanted };
    store.setState({ follow });
  };

  const follow = (s: Session) => {
    const position = s.audio!.currentTime;
    store.setState({ position });
    const cue = cueAt(s.timeline, position);
    if (cue === s.cue) {
      const told = store.getState().follow;
      if (told && Date.now() - told.sentAt >= FOLLOW_EVERY) tell(s);
      return;
    }
    s.cue = cue;
    // The slide first: the other way round, the old one would flash back to plain words.
    const slideKey = s.timeline.cues[cue]?.slideKey;
    if (slideKey) presenter.getState().followTo(slideKey);
    if (session === s) tell(s);
  };

  const run = (s: Session) => {
    store.setState({ status: "playing", problem: undefined });
    follow(s);
    tell(s);
    s.timer = setInterval(() => follow(s), TICK);
  };

  /**
   * The computer can start or stop the sound by itself (a media key, a headset button). The words
   * must never fall behind, so a stop counts as Pause, and only the app's own Play starts it again.
   */
  const watch = (s: Session, audio: PlayerAudio) => {
    audio.onended = () => {
      if (session !== s) return;
      const { follow } = store.getState();
      end();
      // The last words stay coloured until the slide changes.
      if (follow && isCurrent(presenter.getState(), follow)) {
        store.setState({ follow: { ...follow, position: Math.max(follow.position, ...follow.words.map((w) => w.end)), sentAt: Date.now(), playing: false } });
      }
    };
    audio.onpause = () => {
      if (session !== s || !s.wanted || s.fading || audio.ended || !audio.paused) return;
      s.wanted = false;
      clearInterval(s.timer);
      store.setState({ status: "paused", position: audio.currentTime });
      tell(s);
    };
    audio.onplay = () => {
      if (session === s && !s.wanted && !audio.paused) audio.pause();
    };
  };

  presenter.subscribe((state, before) => {
    const s = session;
    const { follow } = store.getState();
    if (!s && follow && !isCurrent(state, follow)) store.setState({ follow: undefined });
    if (!s || (state.slides === before.slides && state.index === before.index)) return;
    // The order changed, or the item is gone: the words and the music no longer belong together.
    if (state.slides !== before.slides && slidesOf(state, s.itemId) !== s.slides) return end();
    // Only leaving counts: Play may be pressed for an item before it is on screen.
    if (isShowing(state, s.itemId) || !isShowing(before, s.itemId) || s.fading) return;
    if (store.getState().status === "playing") fadeOut(s, LEAVE_FADE);
    else end();
  });

  const play = async (request: PlayRequest) => {
    if (session && session.itemId === request.itemId && !session.fading) {
      const s = session;
      if (store.getState().status !== "paused") return;
      s.wanted = true;
      try {
        await s.audio!.play();
        // Pressed twice, or stopped meanwhile.
        if (session === s && s.wanted && store.getState().status === "paused") run(s);
      } catch {
        s.wanted = false;
        if (session === s) store.setState({ problem: "blocked" });
      }
      return;
    }

    end();
    const slides = slidesOf(presenter.getState(), request.itemId);
    const built = buildTimeline(request.song, request.itemId, request.arrangement);
    if (!built.ok || slides === "[]") return;
    const s: Session = { itemId: request.itemId, slides, timeline: built.timeline, speed: clamp(request.speed, MIN_SPEED, MAX_SPEED), wanted: true };
    session = s;
    store.setState({ status: "loading", itemId: s.itemId, duration: 0 });

    let audio: PlayerAudio;
    try {
      audio = await loadTrack(s.timeline);
    } catch (e) {
      if (session === s) end(e instanceof MusicMissingError ? "missing" : "failed");
      return;
    }
    if (session !== s) return audio.dispose();
    s.audio = audio;
    audio.playbackRate = s.speed;
    audio.volume = store.getState().volume;
    watch(s, audio);
    try {
      await audio.play();
    } catch (e) {
      if (session === s) end(e instanceof Error && e.name === "NotSupportedError" ? "failed" : "blocked");
      return;
    }
    if (session !== s) return;
    store.setState({ duration: audio.duration });
    if (s.wanted) run(s);
  };

  return {
    store,
    play,

    pause() {
      if (session && store.getState().status === "loading") return end();
      if (!session?.audio || session.fading || store.getState().status !== "playing") return;
      clearInterval(session.timer);
      session.wanted = false;
      session.audio.pause();
      store.setState({ status: "paused", position: session.audio.currentTime });
      tell(session);
    },

    stop() {
      if (!session) return;
      if (store.getState().status === "playing") fadeOut(session, STOP_FADE);
      else end();
    },

    setSpeed(speed) {
      if (!session) return;
      session.speed = clamp(speed, MIN_SPEED, MAX_SPEED);
      if (!session.audio) return;
      session.audio.playbackRate = session.speed;
      tell(session);
    },

    setVolume(value) {
      const volume = clamp(value, 0, 1);
      store.setState({ volume });
      saveVolume(volume);
      if (session?.audio && !session.fading) session.audio.volume = volume;
    },

    setFollowWords(on) {
      store.setState({ followWords: on });
      saveFollowWords(on);
      if (session?.audio) tell(session);
      else store.setState({ follow: undefined });
    },
  };
}

// ---------------------------------------------------------------------------
// The app's own player
// ---------------------------------------------------------------------------

function savedVolume(): number {
  try {
    const saved = Number.parseFloat(localStorage.getItem(VOLUME_KEY) ?? "");
    return Number.isFinite(saved) ? clamp(saved, 0, 1) : 1;
  } catch {
    return 1;
  }
}

function saveVolume(volume: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Only remembered until the app closes.
  }
}

function savedFollowWords(): boolean {
  try {
    return localStorage.getItem(FOLLOW_KEY) !== "no";
  } catch {
    return true;
  }
}

function saveFollowWords(on: boolean) {
  try {
    localStorage.setItem(FOLLOW_KEY, on ? "yes" : "no");
  } catch {
    // Only remembered until the app closes.
  }
}

async function decode(mediaId: string): Promise<Decoded> {
  const blob = await getMediaBlob(mediaId);
  if (!blob) throw new MusicMissingError();
  if (blob.size > MAX_FILE_BYTES) throw new RangeError("The music file is too big");
  const context = new OfflineAudioContext(2, 1, SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  return { sampleRate: SAMPLE_RATE, channels: Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)) };
}

/** Only the app's own buttons work the music: a media key or headset button pressed by accident does nothing. */
function ignoreMediaKeys() {
  for (const action of ["play", "pause", "stop", "seekbackward", "seekforward", "seekto"] as const) {
    try {
      navigator.mediaSession?.setActionHandler(action, () => {});
    } catch {
      // Not every browser knows every action.
    }
  }
}

/** Join the pieces and make them ready to play, as one sound. */
async function loadTrack(timeline: MusicTimeline): Promise<PlayerAudio> {
  const files = new Map<string, Decoded>();
  let samples = 0;
  for (const { mediaId } of timeline.pieces) {
    if (files.has(mediaId)) continue;
    const audio = await decode(mediaId);
    samples += audio.channels[0].length;
    if (samples > MAX_DECODED_SECONDS * SAMPLE_RATE) throw new RangeError("The music is too long");
    files.set(mediaId, audio);
  }
  const track = mixPieces(timeline.pieces.map(({ mediaId, start }) => ({ start, audio: files.get(mediaId)! })));
  const url = URL.createObjectURL(new Blob([encodeWav(track)], { type: "audio/wav" }));
  const element = new Audio(url);
  element.preservesPitch = true;
  ignoreMediaKeys();
  return Object.assign(element, {
    dispose() {
      element.pause();
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
    },
    // Through unknown: the browser types "onended" and the others as taking an event, which the player doesn't use.
  }) as unknown as PlayerAudio;
}

export const musicPlayer = createMusicPlayer({ presenter: appPresenter, loadTrack });
