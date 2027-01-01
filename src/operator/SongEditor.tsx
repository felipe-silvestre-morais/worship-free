import { Copy, Music, Printer, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { printSongs } from "./songPdf";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { SlideView } from "../components/SlideView";
import { ConfirmButton, Field, SECTION_CHIP, ThemeSelect } from "../components/ui";
import { buildSongSlides } from "../lib/slides";
import { crowdedSlides, isCrowded, LINES_PER_SLIDE } from "../lib/lyricFit";
import { findTheme } from "../lib/themes";
import { logoSettings } from "./useSlideLook";
import { parseSongText, sectionName, serializeSongText } from "../lib/songText";
import { detectParts, insertHeaderAt, pastedLyrics, tagBlockAt } from "../lib/songParts";
import { useT } from "../i18n/react";
import { everyTranslation, LANGUAGES, languageName } from "../i18n/core";
import { savedSong, withoutMusic } from "../lib/songMusic";
import type { LicenseStatus, SectionType, Song } from "../lib/types";
import { useAppStore } from "./appStore";
import { SequenceEditor } from "./SequenceEditor";

interface Props {
  /** The song to edit, or undefined for a new song. */
  song: Song | undefined;
  onClose: () => void;
  /** Edit another song instead (a copy of this one). */
  onEdit: (song: Song) => void;
}

const INSERT_TYPES: SectionType[] = ["verse", "pre-chorus", "chorus", "bridge", "refrain", "intro", "tag", "outro"];

const LICENSES = [
  { value: "licensed", label: "song.licensed" },
  { value: "user-owned", label: "song.ownSong" },
  { value: "public-domain", label: "song.publicDomain" },
] as const satisfies { value: LicenseStatus; label: string }[];

export function SongEditor({ song, onClose, onEdit }: Props) {
  const saveSong = useAppStore((s) => s.saveSong);
  const deleteSong = useAppStore((s) => s.deleteSong);
  const t = useT();

  const [title, setTitle] = useState(song?.title ?? "");
  const [author, setAuthor] = useState(song?.author ?? "");
  const [language, setLanguage] = useState(song?.language ?? useAppStore.getState().language);
  const [copyright, setCopyright] = useState(song?.copyright ?? "");
  const [ccliNumber, setCcliNumber] = useState(song?.ccliNumber ?? "");
  const [license, setLicense] = useState<LicenseStatus>(song?.licenseStatus ?? "licensed");
  const [tags, setTags] = useState(song?.tags.join(", ") ?? "");
  const [lyrics, setLyrics] = useState(song ? serializeSongText(song.sections) : "");
  const [sequence, setSequence] = useState<string[]>(song?.arrangement ?? []);
  const [themeId, setThemeId] = useState<string | undefined>(song?.themeId);
  const themes = useAppStore((s) => s.themes);
  const church = useAppStore((s) => s.church);
  const previewTheme = findTheme(themeId ?? church.defaultThemeId, themes);
  const logo = logoSettings(church);
  const lyricsRef = useRef<HTMLTextAreaElement>(null);
  const cursorPlaced = useRef(false);
  /** After "Detect parts": what it found, and the lyrics and sequence to go back to. */
  const [detectNote, setDetectNote] = useState<{ found: boolean; undo?: { lyrics: string; sequence: string[] } } | null>(null);

  /** The music is timed to these exact words, so only the title and other details can change. */
  const music = song?.music;
  const parsed = useMemo(() => parseSongText(lyrics), [lyrics]);
  const sections = song?.music ? song.sections : parsed.sections;
  const warnings = song?.music ? [] : parsed.warnings;
  const sectionIds = new Set(sections.map((s) => s.id));
  const missingInSequence = sequence.filter((id) => !sectionIds.has(id));
  /** Parts with a slide whose words would be shrunk too small to read, and which slide. */
  const crowded = useMemo(
    () =>
      sections.flatMap((s) =>
        crowdedSlides(s.lyrics).map((c) => {
          const name = s.label || s.id;
          return { id: s.id, label: c.pages > 1 ? `${name} (${c.page + 1}/${c.pages})` : name };
        }),
      ),
    [sections],
  );
  const crowdedIds = new Set(crowded.map((c) => c.id));

  const typed: Song = {
    id: song?.id ?? "draft",
    title: title.trim(),
    author: author.trim() || undefined,
    copyright: copyright.trim() || undefined,
    ccliNumber: ccliNumber.trim() || undefined,
    licenseStatus: license,
    language,
    tags: tags
      .split(",")
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
    sections,
    arrangement: sequence.filter((id) => sectionIds.has(id)),
    themeId,
  };
  const draft = savedSong(typed, song);
  const slides = buildSongSlides(draft, { keyPrefix: "preview", maxLines: LINES_PER_SLIDE });
  const canSave = draft.title !== "" && sections.length > 0;

  const save = () => {
    if (!canSave) return;
    saveSong({ ...draft, id: song?.id ?? crypto.randomUUID() });
    onClose();
  };

  const copyWithoutMusic = () => {
    if (!song) return;
    const copy = withoutMusic(song, crypto.randomUUID(), everyTranslation("music.titleSuffix"));
    saveSong(copy);
    onEdit(copy);
  };

  // Ctrl/Cmd+S saves.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Replace the lyrics through the browser's own editing, so Ctrl+Z can undo it. */
  const replaceLyrics = (next: string, caret: number) => {
    const el = lyricsRef.current;
    if (next === lyrics) {
      el?.focus();
      el?.setSelectionRange(caret, caret);
      return;
    }
    if (el) {
      el.focus();
      el.select();
      if (!document.execCommand("insertText", false, next)) setLyrics(next);
    } else setLyrics(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  /**
   * A part chip: give the block of lyrics under the cursor that heading (replacing the one it
   * has), numbering verses automatically. Until the lyrics box has been clicked into, add at the end.
   */
  const tagSection = (type: SectionType) => {
    const el = lyricsRef.current;
    const edit = el && cursorPlaced.current ? tagBlockAt(lyrics, el.selectionStart, type) : insertHeaderAt(lyrics, lyrics.length, type);
    replaceLyrics(edit.text, edit.caret);
  };

  const detect = () => {
    const found = detectParts(lyrics);
    const undo = { lyrics, sequence };
    if (found.text === lyrics.trim() && found.sequence.length === 0) {
      setDetectNote({ found: false });
      return;
    }
    replaceLyrics(found.text, 0);
    setSequence(found.sequence);
    setDetectNote({ found: true, undo });
  };

  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const plain = e.clipboardData.getData("text/plain");
    const text = pastedLyrics(plain, e.clipboardData.getData("text/html") || undefined);
    if (text === plain) return;
    e.preventDefault();
    if (!document.execCommand("insertText", false, text)) {
      const el = e.currentTarget;
      const { selectionStart: start, selectionEnd: end } = el;
      setLyrics(lyrics.slice(0, start) + text + lyrics.slice(end));
      requestAnimationFrame(() => el.setSelectionRange(start + text.length, start + text.length));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#0b100e]/55 p-4 backdrop-blur-[2px]" role="dialog" aria-modal aria-label={song ? t("library.editSong") : t("library.newSong")}>
      <div className="flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <h2 className="heading truncate">{song ? t("library.editSong") : t("library.newSong")}</h2>
          <div className="ml-auto flex items-center gap-2">
            {song && (
              <ConfirmButton
                className="btn btn-ghost hover:!text-danger"
                onConfirm={() => {
                  deleteSong(song.id);
                  onClose();
                }}
                heading={t("confirm.deleteNamed", { name: song.title || t("common.untitled") })}
                message={t("confirm.songText")}
              >
                <Trash2 size={15} /> {t("common.delete")}
              </ConfirmButton>
            )}
            <button
              className="btn btn-ghost"
              disabled={!canSave}
              onClick={() => void printSongs([{ song: { ...draft, id: song?.id ?? "draft" } }], draft.title).catch((e) => alert(t("export.failed", { error: e instanceof Error ? e.message : String(e) })))}
              title={t("print.songTitle")}
            >
              <Printer size={15} /> {t("print.song")}
            </button>
            <button className="btn" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button className="btn btn-primary" onClick={save} disabled={!canSave} title={canSave ? t("song.saveTitle") : t("song.needTitle")}>
              {t("song.save")} <span className="kbd !border-accent-ink/30">Ctrl S</span>
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* Left: details + lyrics */}
          <div className="scroll-quiet flex min-h-0 flex-col gap-4 overflow-auto border-r border-line p-5">
            <input
              className="w-full border-b border-line bg-transparent pb-2 font-serif text-[26px] font-semibold text-ink outline-none placeholder:text-ink-3 focus:border-accent focus-visible:outline-none"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("song.titlePlaceholder")}
              aria-label={t("form.title")}
              autoFocus
            />

            <div className="grid grid-cols-2 gap-3">
              <Field label={t("song.writtenBy")}>
                <input className="field" value={author} onChange={(e) => setAuthor(e.target.value)} />
              </Field>
              <Field label={t("song.language")}>
                <select className="field" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {!LANGUAGES.some((l) => l.code === language) && <option value={language}>{languageName(language)}</option>}
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("song.copyright")}>
                <input className="field" value={copyright} onChange={(e) => setCopyright(e.target.value)} placeholder={t("song.copyrightPlaceholder")} />
              </Field>
              <Field label={t("song.ccli")}>
                <input
                  className="field tabular-nums"
                  value={ccliNumber}
                  onChange={(e) => setCcliNumber(e.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                />
              </Field>
              <Field label={t("song.licence")}>
                <select className="field" value={license} onChange={(e) => setLicense(e.target.value as LicenseStatus)}>
                  {LICENSES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {t(l.label)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("common.theme")}>
                <ThemeSelect themes={themes} value={themeId} onChange={setThemeId} inheritLabel={t("song.playlistTheme")} />
              </Field>
              <Field label={t("song.tags")} hint={t("song.tagsHint")}>
                <input className="field" value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t("song.tagsPlaceholder")} />
              </Field>
            </div>

            <div className="flex min-h-72 flex-1 flex-col" data-tour="song-lyrics">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[13px] font-bold text-ink-2">{t("song.lyrics")}</span>
                {!music && (
                  <>
                    <button
                      className="mr-auto inline-flex h-6 items-center gap-1 rounded border border-line bg-surface px-2 text-xs text-ink-2 transition hover:border-accent hover:text-ink disabled:opacity-50"
                      onClick={detect}
                      disabled={lyrics.trim() === ""}
                      title={t("song.detectPartsTitle")}
                    >
                      <Sparkles size={13} /> {t("song.detectParts")}
                    </button>
                    <span className="text-xs text-ink-3">{t("song.insertHeading")}</span>
                    {INSERT_TYPES.map((type) => (
                      <button
                        key={type}
                        className={`h-6 rounded border px-2 text-xs transition hover:brightness-95 dark:hover:brightness-125 ${SECTION_CHIP[type]}`}
                        // Keep the cursor in the lyrics box, so the chip knows which part it is in.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => tagSection(type)}
                      >
                        {sectionName(type)}
                      </button>
                    ))}
                  </>
                )}
              </div>
              {music && (
                <div className="mb-2 rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
                  <p className="flex items-center gap-1.5">
                    <Music size={14} className="shrink-0 text-accent-text" /> {t("music.wordsLocked")}
                  </p>
                  <button className="btn mt-2" onClick={copyWithoutMusic}>
                    <Copy size={15} /> {t("music.copyWithout")}
                  </button>
                  {music.credits && <p className="mt-2 text-xs whitespace-pre-line text-ink-3">{music.credits}</p>}
                </div>
              )}
              <textarea
                ref={lyricsRef}
                className="field min-h-64 flex-1 resize-none font-serif text-[15px] leading-relaxed"
                value={lyrics}
                readOnly={!!music}
                onChange={(e) => {
                  setLyrics(e.target.value);
                  setDetectNote(null);
                }}
                onPaste={music ? undefined : paste}
                onFocus={() => (cursorPlaced.current = true)}
                spellCheck
                placeholder={t("song.lyricsPlaceholder", { verse: `${sectionName("verse")} 1`, chorus: sectionName("chorus") })}
                aria-label={t("song.lyrics")}
              />
              {detectNote && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-2" role="status">
                  <Sparkles size={13} className="shrink-0" /> {detectNote.found ? t("song.detected") : t("song.detectedNothing")}
                  {detectNote.undo && (
                    <button
                      className="ml-1 font-semibold text-accent underline-offset-2 hover:underline"
                      onClick={() => {
                        const { undo } = detectNote;
                        replaceLyrics(undo!.lyrics, 0);
                        setSequence(undo!.sequence);
                        setDetectNote(null);
                      }}
                    >
                      {t("common.undo")}
                    </button>
                  )}
                </p>
              )}
              {(warnings.length > 0 || crowded.length > 0) && (
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                  {warnings.map((w) => (
                    <li key={w} className="flex items-start gap-1.5">
                      <TriangleAlert size={13} className="mt-px shrink-0" /> {w}
                    </li>
                  ))}
                  {crowded.map((c) => (
                    <li key={`crowded:${c.label}`} className="flex items-start gap-1.5" data-crowded={c.id}>
                      <TriangleAlert size={13} className="mt-px shrink-0" /> {t("song.warnCrowded", { label: c.label })}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right: sections, sequence, slide preview */}
          <div className="scroll-quiet flex min-h-0 flex-col gap-5 overflow-auto bg-surface-2 p-5">
            <div>
              <h3 className="panel-title">{t("song.parts")}</h3>
              <div className="flex flex-wrap gap-1.5">
                {sections.map((s) => (
                  <span
                    key={s.id}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs ${SECTION_CHIP[s.type]}`}
                    title={crowdedIds.has(s.id) ? t("song.crowdedSlide") : undefined}
                  >
                    <b>{s.id}</b> {s.label}
                    {crowdedIds.has(s.id) && <TriangleAlert size={12} className="text-amber-700 dark:text-amber-300" aria-label={t("song.crowdedSlide")} />}
                  </span>
                ))}
                {sections.length === 0 && <span className="text-sm text-ink-3">{t("song.partsEmpty", { verse: `${sectionName("verse")} 1`, chorus: sectionName("chorus") })}</span>}
              </div>
            </div>

            {!music && (
              <div>
                <SequenceEditor sections={sections} value={sequence} onChange={setSequence} />
                {missingInSequence.length > 0 && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                    <TriangleAlert size={13} /> {t("song.dropped", { parts: missingInSequence.join(", ") })}
                  </p>
                )}
              </div>
            )}

            <div className="min-h-0">
              <h3 className="panel-title">
                {t("library.slides")} <span className="font-normal text-ink-3">{slides.length}</span>
              </h3>
              <ol className="grid grid-cols-2 gap-3">
                {slides.map((slide) => {
                  const tooFull = isCrowded(slide.lines);
                  return (
                    <li key={slide.key} title={tooFull ? t("song.crowdedSlide") : undefined}>
                      <div className={`aspect-video overflow-hidden rounded-md ring-1 ${tooFull ? "ring-2 ring-amber-500" : "ring-line"}`}>
                        <SlideView slide={slide} theme={previewTheme} logo={logo} />
                      </div>
                      <div className={`mt-1 flex items-center gap-1 text-xs ${tooFull ? "text-amber-800 dark:text-amber-300" : "text-ink-3"}`}>
                        {tooFull && <TriangleAlert size={12} className="shrink-0" />}
                        <span className="truncate">{slide.label}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}