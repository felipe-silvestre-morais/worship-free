import { Check, Music, Pause, Play, Square } from "lucide-react";
import { useId, type MouseEvent } from "react";
import { useStore } from "zustand";
import { useT } from "../i18n/react";
import { formatClock } from "../lib/countdown";
import { buildTimeline, toggleVerse, verseSwitches } from "../lib/musicTimeline";
import type { Song, SongItem } from "../lib/types";
import { useAppStore } from "./appStore";
import { MAX_SPEED, MIN_SPEED, musicPlayer } from "./musicPlayer";

const PROBLEMS = { missing: "music.missing", failed: "music.failed", blocked: "music.blocked" } as const;

/**
 * After a mouse click, let go of the control: otherwise Space or the arrow keys (or a clicker)
 * would work it again instead of changing the slide. Someone using the keyboard keeps their place.
 */
const letGo = (e: MouseEvent<HTMLElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
};

/** Play, pause and stop the music of the song on screen, and choose its verses, speed and volume. */
export function MusicControls({ item, song }: { item: SongItem; song: Song }) {
  const t = useT();
  const music = useStore(musicPlayer.store);
  const setItemSequence = useAppStore((s) => s.setItemSequence);
  const updateItem = useAppStore((s) => s.updateItem);

  const mine = music.itemId === item.id;
  const status = mine ? music.status : "idle";
  const speed = item.musicSpeed ?? 1;
  const built = buildTimeline(song, item.id, item.arrangement);
  const labels = new Map(song.sections.map((s) => [s.id, s.label ?? s.id]));
  const message = !built.ok
    ? t("music.noMusicFor", { parts: built.missing.map((id) => labels.get(id) ?? id).join(", ") })
    : mine && music.problem
      ? t(PROBLEMS[music.problem])
      : undefined;

  const playing = status === "playing";
  const loading = status === "loading";
  const playLabel = loading ? t("music.loading") : playing ? t("music.pause") : t("music.play");

  const changeSpeed = (value: number) => {
    musicPlayer.setSpeed(value);
    updateItem({ ...item, musicSpeed: value === 1 ? undefined : value });
  };

  return (
    <div className="mt-3 rounded-lg border border-stage-line px-3 py-2" data-music={status}>
      <div className="flex items-center gap-2">
        <button
          className={`btn-stage !h-11 min-w-32 text-base font-bold ${playing ? "" : "!border-accent !bg-accent !text-accent-ink hover:!bg-accent-hover"}`}
          disabled={!built.ok || loading}
          onClick={(e) => {
            letGo(e);
            if (playing) musicPlayer.pause();
            else void musicPlayer.play({ itemId: item.id, song, arrangement: item.arrangement, speed });
          }}
        >
          {playing ? <Pause size={18} fill="currentColor" /> : loading ? <Music size={18} /> : <Play size={18} fill="currentColor" />}
          {playLabel}
        </button>
        <button
          className="btn-stage !h-11"
          disabled={status === "idle"}
          onClick={(e) => {
            letGo(e);
            musicPlayer.stop();
          }}
        >
          <Square size={14} fill="currentColor" /> {t("music.stop")}
        </button>
        {(playing || status === "paused") && (
          <span className="ml-auto text-sm text-stage-ink-2 tabular-nums">
            {formatClock(music.position)} / {formatClock(music.duration)}
          </span>
        )}
      </div>

      {message && (
        <p className="mt-2 text-[13px] text-amber-300" role="status">
          {message}
        </p>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("music.verses")} title={status === "idle" ? undefined : t("music.versesLocked")}>
          <span className="mr-1 text-[13px] text-stage-ink-2">{t("music.verses")}</span>
          {verseSwitches(song, item.arrangement).map((verse) => (
            <button
              key={verse.id}
              className={`btn-stage !h-11 min-w-11 !gap-1 !px-2 ${verse.on ? "" : "!border-dashed text-stage-ink-2"}`}
              aria-pressed={verse.on}
              aria-label={verse.label}
              disabled={status !== "idle"}
              onClick={(e) => {
                letGo(e);
                setItemSequence(item.id, toggleVerse(song, item.arrangement, verse.id));
              }}
            >
              {verse.label.match(/\d+/)?.[0] ?? verse.label}
              {verse.on && <Check size={14} strokeWidth={3} />}
            </button>
          ))}
        </div>
        <button
          className={`btn-stage !h-11 !gap-1 ${music.followWords ? "" : "!border-dashed text-stage-ink-2"}`}
          aria-pressed={music.followWords}
          title={t("music.followTitle")}
          onClick={(e) => {
            letGo(e);
            musicPlayer.setFollowWords(!music.followWords);
          }}
        >
          {t("music.follow")}
          {music.followWords && <Check size={14} strokeWidth={3} />}
        </button>
        <Slider
          label={t("music.speed")}
          ends={[t("music.slower"), t("music.faster")]}
          min={MIN_SPEED}
          max={MAX_SPEED}
          value={speed}
          text={`${Math.round(speed * 100)}%`}
          onChange={changeSpeed}
        />
        <Slider
          label={t("music.volume")}
          min={0}
          max={1}
          value={music.volume}
          text={`${Math.round(music.volume * 100)}%`}
          onChange={(value) => musicPlayer.setVolume(value)}
        />
      </div>
    </div>
  );
}

function Slider({
  label,
  ends,
  min,
  max,
  value,
  text,
  onChange,
}: {
  label: string;
  /** Words at the two ends. */
  ends?: [string, string];
  min: number;
  max: number;
  value: number;
  /** The value, for screen readers. */
  text: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-fit flex-1 items-center gap-2 text-[13px] text-stage-ink-2">
      <label htmlFor={id}>{label}</label>
      {ends && <span className="text-[11.5px]">{ends[0]}</span>}
      <input
        id={id}
        type="range"
        className="h-11 min-w-16 flex-1 cursor-pointer accent-accent"
        min={min}
        max={max}
        step={0.05}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => e.currentTarget.blur()}
      />
      {ends && <span className="text-[11.5px]">{ends[1]}</span>}
    </div>
  );
}
