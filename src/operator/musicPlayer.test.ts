import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPresenterStore } from "../lib/presenter";
import { positionAt } from "../lib/followWords";
import { buildPlaylistSlides } from "../lib/slides";
import type { MusicPiece, Playlist, Song } from "../lib/types";
import { createMusicPlayer, MusicMissingError, type PlayerAudio, type PlayRequest } from "./musicPlayer";

// Intro 2 s; each verse 10 s (second slide 6 s in), then its last line 4 s.
const piece = (length: number, cues: MusicPiece["cues"] = []): MusicPiece => ({ mediaId: "abcdef01", length, cues });
const verse = { body: piece(10, [{ page: 0, at: 0 }, { page: 1, at: 6 }]), close: piece(4), final: piece(4) };
const hymn: Song = {
  id: "s",
  title: "Hymn",
  licenseStatus: "public-domain",
  language: "en",
  tags: [],
  sections: ["V1", "V2", "V3"].map((id) => ({ id, type: "verse", lyrics: `${id} one\n\n${id} two` })),
  arrangement: ["V1", "V2"],
  music: { version: 1, intro: piece(2), sections: { V1: verse, V2: verse, V3: verse }, credits: "" },
};
const LENGTH = 30;

class FakeAudio implements PlayerAudio {
  currentTime = 0;
  duration = LENGTH;
  volume = 1;
  playbackRate = 1;
  playing = false;
  disposed = false;
  ended = false;
  onended: (() => void) | null = null;
  onplay: (() => void) | null = null;
  onpause: (() => void) | null = null;
  get paused() {
    return !this.playing;
  }
  refuse = false;
  async play() {
    if (this.refuse) throw new Error("NotAllowedError");
    this.playing = true;
    // As in a browser, the events come a moment later, also for the app's own calls.
    queueMicrotask(() => this.onplay?.());
  }
  pause() {
    this.playing = false;
    queueMicrotask(() => this.onpause?.());
  }
  dispose() {
    this.playing = false;
    this.disposed = true;
  }
}

let presenter: ReturnType<typeof createPresenterStore>;
let audios: FakeAudio[];

const playlist = (order?: string[], ids = ["a", "b"]): Playlist => ({
  id: "p",
  name: "Sunday",
  items: ids.map((id) => ({ kind: "song", id, songId: "s", ...(id === "a" && order ? { arrangement: order } : {}) })),
});
const show = (list = playlist()) => {
  const { slides, itemStarts } = buildPlaylistSlides(list, [hymn]);
  presenter.getState().load(slides, itemStarts);
};
const key = () => presenter.getState().current()?.key;
const request = (itemId = "a", more: Partial<PlayRequest> = {}): PlayRequest => ({ itemId, song: hymn, speed: 1, ...more });

const setup = (load?: () => Promise<PlayerAudio>) =>
  createMusicPlayer({
    presenter,
    loadTrack:
      load ??
      (async () => {
        const audio = new FakeAudio();
        audios.push(audio);
        return audio;
      }),
  });

/** Let time pass, with the music running if it is playing. */
const pass = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    for (const a of audios) if (a.playing) a.currentTime += 0.1;
    vi.advanceTimersByTime(100);
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  presenter = createPresenterStore();
  audios = [];
  show();
});
afterEach(() => vi.useRealTimers());

describe("music player", () => {
  it("starts on the first slide and changes slide at each cue", async () => {
    const player = setup();
    presenter.getState().goTo(2);
    await player.play(request());
    expect(player.store.getState()).toMatchObject({ status: "playing", itemId: "a", duration: LENGTH });
    expect(key()).toBe("a:0:0");
    pass(8.3);
    expect(key()).toBe("a:0:1");
    pass(8);
    expect(key()).toBe("a:1:0");
    expect(player.store.getState().position).toBeCloseTo(16.3);
  });

  it("leaves the words alone after Next, until the next cue", async () => {
    const player = setup();
    await player.play(request());
    pass(2.5);
    presenter.getState().goTo(3);
    pass(2.5);
    expect(key()).toBe("a:1:1");
    pass(3.3);
    expect(key()).toBe("a:0:1");
    expect(player.store.getState().status).toBe("playing");
  });

  it("brings the first words back when the singing starts, after Next during the intro", async () => {
    const player = setup();
    await player.play(request());
    presenter.getState().nextSlide();
    pass(1);
    expect(key()).toBe("a:0:1");
    pass(1.3);
    expect(key()).toBe("a:0:0");
  });

  it("keeps the words and the music when an item above is added or removed", async () => {
    const player = setup();
    await player.play(request("b"));
    presenter.getState().goTo(4);
    show(playlist(undefined, ["new", "a", "b"]));
    expect(key()).toBe("b:0:0");
    pass(3);
    show(playlist(undefined, ["b"]));
    expect(key()).toBe("b:0:0");
    pass(3);
    expect(player.store.getState().status).toBe("playing");
  });

  it("shows Paused when the computer pauses the music by itself", async () => {
    const player = setup();
    await player.play(request());
    pass(3);
    audios[0].pause();
    await Promise.resolve();
    expect(player.store.getState().status).toBe("paused");
    await player.play(request());
    pass(6);
    expect(player.store.getState().status).toBe("playing");
    expect(key()).toBe("a:0:1");
  });

  it("doesn't let the computer start music that was paused in the app", async () => {
    const player = setup();
    await player.play(request());
    pass(3);
    player.pause();
    await Promise.resolve();
    await audios[0].play();
    await Promise.resolve();
    expect(audios[0].playing).toBe(false);
    expect(player.store.getState().status).toBe("paused");
  });

  it("keeps a black screen black when the words change", async () => {
    const player = setup();
    await player.play(request());
    presenter.getState().toggleScreen("black");
    pass(8.3);
    expect(presenter.getState()).toMatchObject({ index: 1, screen: "black" });
  });

  it("pauses and carries on from the same place", async () => {
    const player = setup();
    await player.play(request());
    pass(5);
    player.pause();
    expect(player.store.getState().status).toBe("paused");
    pass(20);
    await player.play(request());
    expect(audios).toHaveLength(1);
    expect(audios[0].currentTime).toBeCloseTo(5);
    expect(player.store.getState().status).toBe("playing");
    pass(3.3);
    expect(key()).toBe("a:0:1");
  });

  it("fades out over 2 s when another item is shown", async () => {
    const player = setup();
    await player.play(request());
    pass(7.5);
    presenter.getState().nextItem();
    pass(1);
    expect(audios[0].volume).toBeGreaterThan(0.2);
    expect(audios[0].volume).toBeLessThan(0.8);
    pass(1.2);
    expect(player.store.getState().status).toBe("idle");
    expect(audios[0].disposed).toBe(true);
    expect(key()).toBe("b:0:0");
  });

  it("stops at once when another item is shown while paused", async () => {
    const player = setup();
    await player.play(request());
    player.pause();
    presenter.getState().nextItem();
    expect(player.store.getState().status).toBe("idle");
    expect(audios[0].disposed).toBe(true);
  });

  it("Stop is silent within 0.5 s and returns to the start", async () => {
    const player = setup();
    await player.play(request());
    pass(9);
    player.stop();
    pass(0.5);
    expect(audios[0].disposed).toBe(true);
    expect(player.store.getState()).toMatchObject({ status: "idle", position: 0 });
    await player.play(request());
    expect(audios[1].currentTime).toBe(0);
    expect(audios[1].volume).toBe(1);
  });

  it("stops when the order changes, even if the new order has as many slides", async () => {
    const player = setup();
    await player.play(request());
    show(playlist(["V1", "V3"]));
    expect(player.store.getState().status).toBe("idle");
    expect(audios[0].disposed).toBe(true);
    pass(20);
    expect(key()).toBe("a:0:0");
  });

  it("stops when the item is removed", async () => {
    const player = setup();
    await player.play(request());
    show(playlist(undefined, ["b"]));
    expect(player.store.getState().status).toBe("idle");
    pass(20);
    expect(key()).toBe("b:0:0");
  });

  it("keeps playing when the same slides are loaded again", async () => {
    const player = setup();
    await player.play(request());
    show();
    pass(8.3);
    expect(player.store.getState().status).toBe("playing");
    expect(key()).toBe("a:0:1");
  });

  it("only the latest Play wins", async () => {
    const waiting: ((audio: PlayerAudio) => void)[] = [];
    const player = setup(() => new Promise((resolve) => waiting.push(resolve)));
    const [first, second] = [new FakeAudio(), new FakeAudio()];
    const a = player.play(request("a"));
    const b = player.play(request("b"));
    waiting[1](second);
    waiting[0](first);
    await Promise.all([a, b]);
    expect(first).toMatchObject({ playing: false, disposed: true });
    expect(second.playing).toBe(true);
    expect(player.store.getState()).toMatchObject({ status: "playing", itemId: "b" });
    expect(key()).toBe("b:0:0");
  });

  it("does not load twice when Play is pressed twice", async () => {
    const player = setup();
    await Promise.all([player.play(request()), player.play(request())]);
    await player.play(request());
    expect(audios).toHaveLength(1);
  });

  it("does not start if stopped while loading", async () => {
    let ready!: (audio: PlayerAudio) => void;
    const player = setup(() => new Promise((resolve) => (ready = resolve)));
    const audio = new FakeAudio();
    const play = player.play(request());
    expect(player.store.getState().status).toBe("loading");
    player.stop();
    ready(audio);
    await play;
    expect(audio).toMatchObject({ playing: false, disposed: true });
    expect(player.store.getState().status).toBe("idle");
  });

  it.each([
    ["missing", async () => Promise.reject(new MusicMissingError())],
    ["failed", async () => Promise.reject(new Error("damaged"))],
    ["blocked", async () => Object.assign(new FakeAudio(), { refuse: true })],
  ] as const)("reports a file that is %s and leaves the words alone", async (problem, load) => {
    const player = setup(load);
    presenter.getState().goTo(1);
    await player.play(request());
    expect(player.store.getState()).toMatchObject({ status: "idle", problem });
    expect(key()).toBe("a:0:1");
  });

  it("clears the problem when Play is pressed again", async () => {
    let broken = true;
    const player = setup(async () => {
      if (broken) throw new MusicMissingError();
      return new FakeAudio();
    });
    await player.play(request());
    broken = false;
    await player.play(request());
    expect(player.store.getState()).toMatchObject({ status: "playing", problem: undefined });
  });

  it("stays on the last slide at the end, and Play starts again", async () => {
    const player = setup();
    await player.play(request());
    pass(25);
    audios[0].onended?.();
    expect(key()).toBe("a:1:1");
    expect(player.store.getState().status).toBe("idle");
    await player.play(request());
    expect(key()).toBe("a:0:0");
    expect(audios[1].currentTime).toBe(0);
  });

  it("limits the speed to 0.85 to 1.15", async () => {
    const player = setup();
    await player.play(request("a", { speed: 3 }));
    expect(audios[0].playbackRate).toBe(1.15);
    player.setSpeed(0.1);
    expect(audios[0].playbackRate).toBe(0.85);
  });

  it("keeps the volume for the next song, between silent and full", async () => {
    const player = setup();
    player.setVolume(0.4);
    await player.play(request());
    expect(audios[0].volume).toBe(0.4);
    player.setVolume(7);
    expect(player.store.getState().volume).toBe(1);
    expect(audios[0].volume).toBe(1);
  });
});

describe("following the words", () => {
  const half = (page: number, at: number, end: number) => ({ page, word: 0, at, end });
  const sung = { ...verse, body: { ...verse.body, words: [half(0, 0, 5), half(1, 6, 9)], count: [-1.5, -1, -0.5] } };
  const timed: Song = { ...hymn, music: { ...hymn.music!, sections: { V1: sung, V2: sung, V3: sung } } };
  const play = (more: Partial<PlayRequest> = {}) => request("a", { song: timed, ...more });

  it("says which words are being sung, and where the music is", async () => {
    const player = setup();
    await player.play(play());
    expect(player.store.getState().follow).toMatchObject({
      slideKey: "a:0:0",
      words: [{ word: 0, at: 2, end: 7 }],
      count: { beats: [0.5, 1, 1.5], until: 2 },
      position: 0,
      speed: 1,
      playing: true,
    });
    pass(8.3);
    expect(player.store.getState().follow).toMatchObject({ slideKey: "a:0:1", words: [{ word: 0, at: 8, end: 11 }] });
  });

  it("stands still on pause and carries on at the new speed", async () => {
    const player = setup();
    await player.play(play());
    pass(3);
    player.pause();
    expect(player.store.getState().follow).toMatchObject({ playing: false });
    expect(player.store.getState().follow!.position).toBeCloseTo(3);
    player.setSpeed(0.85);
    await player.play(play());
    expect(player.store.getState().follow).toMatchObject({ playing: true, speed: 0.85 });
  });

  it("passes on a new speed straight away", async () => {
    const player = setup();
    await player.play(play());
    pass(0.5);
    player.setSpeed(1.15);
    expect(player.store.getState().follow).toMatchObject({ speed: 1.15, sentAt: Date.now() });
  });

  it("stands still when the computer pauses the music", async () => {
    const player = setup();
    await player.play(play());
    pass(3);
    audios[0].pause();
    await Promise.resolve();
    expect(player.store.getState().follow).toMatchObject({ playing: false });
  });

  it("sends the position again at least once a second", async () => {
    const player = setup();
    await player.play(play());
    for (let i = 0; i < 20; i++) {
      pass(0.3);
      const follow = player.store.getState().follow!;
      expect(Date.now() - follow.sentAt).toBeLessThanOrEqual(1000);
      expect(positionAt(follow, Date.now())).toBeCloseTo(audios[0].currentTime);
    }
  });

  it("keeps the last words coloured at the end, until the slide changes", async () => {
    const player = setup();
    await player.play(play());
    pass(25);
    audios[0].onended?.();
    const { follow, status } = player.store.getState();
    expect(status).toBe("idle");
    expect(follow).toMatchObject({ slideKey: "a:1:1", playing: false });
    expect(follow!.position).toBeGreaterThanOrEqual(Math.max(...follow!.words.map((w) => w.end)));
    presenter.getState().toggleScreen("black");
    expect(player.store.getState().follow).toBe(follow);
    presenter.getState().nextSlide();
    expect(player.store.getState().follow).toBeUndefined();
  });

  it("lets the last words be switched to plain after the end", async () => {
    const player = setup();
    await player.play(play());
    pass(25);
    audios[0].onended?.();
    player.setFollowWords(false);
    expect(player.store.getState().follow).toBeUndefined();
    player.setFollowWords(true);
  });

  it("changes the slide before saying it is being sung, so no slide flashes", async () => {
    const player = setup();
    const wrong: string[] = [];
    player.store.subscribe((now, before) => {
      if (now.follow?.slideKey !== before.follow?.slideKey && now.follow && key() !== now.follow.slideKey) wrong.push(now.follow.slideKey);
    });
    await player.play(play());
    pass(25);
    expect(wrong).toEqual([]);
  });

  it("follows nothing after Stop, or without word times", async () => {
    const player = setup();
    await player.play(play());
    player.stop();
    pass(0.5);
    expect(player.store.getState().follow).toBeUndefined();
    await player.play(request());
    expect(player.store.getState().follow).toBeUndefined();
  });

  it("can be switched off and on while playing, and remembers it", async () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
    try {
      const player = setup();
      expect(player.store.getState().followWords).toBe(true);
      await player.play(play());
      player.setFollowWords(false);
      expect(player.store.getState().follow).toBeUndefined();
      pass(2);
      expect(player.store.getState().follow).toBeUndefined();
      expect(setup().store.getState().followWords).toBe(false);
      player.setFollowWords(true);
      expect(player.store.getState().follow).toMatchObject({ slideKey: "a:0:0", playing: true });
      expect(setup().store.getState().followWords).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps to the sung slide when the operator moves away", async () => {
    const player = setup();
    await player.play(play());
    pass(3);
    presenter.getState().goTo(3);
    pass(2);
    expect(player.store.getState().follow?.slideKey).toBe("a:0:0");
  });
});
