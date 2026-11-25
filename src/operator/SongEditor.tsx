import { Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SlideView } from "../components/SlideView";
import { ConfirmButton, Field, SECTION_CHIP, ThemeSelect } from "../components/ui";
import { buildSongSlides } from "../lib/slides";
import { findTheme } from "../lib/themes";
import { logoSettings } from "./useSlideLook";
import { nextSectionHeader, parseSongText, SECTION_NAMES, serializeSongText } from "../lib/songText";
import type { LicenseStatus, SectionType, Song } from "../lib/types";
import { useAppStore } from "./appStore";
import { SequenceEditor } from "./SequenceEditor";

interface Props {
  /** The song to edit, or undefined for a new song. */
  song: Song | undefined;
  onClose: () => void;
}

const INSERT_TYPES: SectionType[] = ["verse", "pre-chorus", "chorus", "bridge", "refrain", "intro", "tag", "outro"];

const LICENSES: { value: LicenseStatus; label: string }[] = [
  { value: "licensed", label: "Licensed (e.g. CCLI)" },
  { value: "user-owned", label: "Our own song / used with permission" },
  { value: "public-domain", label: "Public domain" },
];

export function SongEditor({ song, onClose }: Props) {
  const saveSong = useAppStore((s) => s.saveSong);
  const deleteSong = useAppStore((s) => s.deleteSong);

  const [title, setTitle] = useState(song?.title ?? "");
  const [author, setAuthor] = useState(song?.author ?? "");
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

  const { sections, warnings } = useMemo(() => parseSongText(lyrics), [lyrics]);
  const sectionIds = new Set(sections.map((s) => s.id));
  const missingInSequence = sequence.filter((id) => !sectionIds.has(id));

  const draft: Song = {
    id: song?.id ?? "draft",
    title: title.trim(),
    author: author.trim() || undefined,
    copyright: copyright.trim() || undefined,
    ccliNumber: ccliNumber.trim() || undefined,
    licenseStatus: license,
    language: song?.language ?? "en",
    tags: tags
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
    sections,
    arrangement: sequence.filter((id) => sectionIds.has(id)),
    themeId,
  };
  const slides = buildSongSlides(draft, { keyPrefix: "preview", maxLines: 8 });
  const canSave = draft.title !== "" && sections.length > 0;

  const save = () => {
    if (!canSave) return;
    saveSong({ ...draft, id: song?.id ?? crypto.randomUUID() });
    onClose();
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

  /** Insert a section header at the cursor, numbering verses automatically. */
  const insertSection = (type: SectionType) => {
    const el = lyricsRef.current;
    // Until the lyrics box has been clicked into, add at the end.
    const pos = el && cursorPlaced.current ? el.selectionStart : lyrics.length;
    const before = lyrics.slice(0, pos);
    const header = `${nextSectionHeader(before, type)}\n`;
    const prefix = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const next = before + prefix + header + lyrics.slice(pos);
    setLyrics(next);
    requestAnimationFrame(() => {
      const caret = (before + prefix + header).length;
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#0b100e]/55 p-4 backdrop-blur-[2px]" role="dialog" aria-modal aria-label={song ? "Edit song" : "New song"}>
      <div className="flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3">
          <h2 className="heading">{song ? "Edit song" : "New song"}</h2>
          <div className="ml-auto flex items-center gap-2">
            {song && (
              <ConfirmButton
                className="btn btn-ghost hover:!text-danger"
                onConfirm={() => {
                  deleteSong(song.id);
                  onClose();
                }}
                confirmLabel="Delete it and remove it from every playlist?"
              >
                <Trash2 size={15} /> Delete
              </ConfirmButton>
            )}
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={save} disabled={!canSave} title={canSave ? "Save (Ctrl+S)" : "Add a title and some lyrics first"}>
              Save song <span className="kbd !border-accent-ink/30">Ctrl S</span>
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
              placeholder="Song title"
              aria-label="Title"
              autoFocus
            />

            <div className="grid grid-cols-2 gap-3">
              <Field label="Written by">
                <input className="field" value={author} onChange={(e) => setAuthor(e.target.value)} />
              </Field>
              <Field label="Copyright">
                <input className="field" value={copyright} onChange={(e) => setCopyright(e.target.value)} placeholder="2001 Thankyou Music" />
              </Field>
              <Field label="CCLI song number">
                <input
                  className="field tabular-nums"
                  value={ccliNumber}
                  onChange={(e) => setCcliNumber(e.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                />
              </Field>
              <Field label="Licence">
                <select className="field" value={license} onChange={(e) => setLicense(e.target.value as LicenseStatus)}>
                  {LICENSES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Theme">
                <ThemeSelect themes={themes} value={themeId} onChange={setThemeId} inheritLabel="Use the playlist's theme" />
              </Field>
              <Field label="Tags" hint="Separate with commas">
                <input className="field" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="praise, communion, christmas" />
              </Field>
            </div>

            <div className="flex min-h-72 flex-1 flex-col">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[13px] font-bold text-ink-2">Lyrics</span>
                <span className="mr-auto text-xs text-ink-3">Insert a heading:</span>
                {INSERT_TYPES.map((type) => (
                  <button
                    key={type}
                    className={`h-6 rounded border px-2 text-xs transition hover:brightness-95 dark:hover:brightness-125 ${SECTION_CHIP[type]}`}
                    onClick={() => insertSection(type)}
                  >
                    {SECTION_NAMES[type]}
                  </button>
                ))}
              </div>
              <textarea
                ref={lyricsRef}
                className="field min-h-64 flex-1 resize-none font-serif text-[15px] leading-relaxed"
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                onFocus={() => (cursorPlaced.current = true)}
                spellCheck
                placeholder={
                  "Paste or type the lyrics. Put a heading in brackets above each part:\n\n[Verse 1]\nFirst line\nSecond line\n\n[Chorus]\n...\n\nA blank line inside a part starts a new slide."
                }
                aria-label="Lyrics"
              />
              {warnings.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                  {warnings.map((w) => (
                    <li key={w} className="flex items-start gap-1.5">
                      <TriangleAlert size={13} className="mt-px shrink-0" /> {w}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right: sections, sequence, slide preview */}
          <div className="scroll-quiet flex min-h-0 flex-col gap-5 overflow-auto bg-surface-2 p-5">
            <div>
              <h3 className="panel-title">Parts of the song</h3>
              <div className="flex flex-wrap gap-1.5">
                {sections.map((s) => (
                  <span key={s.id} className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs ${SECTION_CHIP[s.type]}`}>
                    <b>{s.id}</b> {s.label}
                  </span>
                ))}
                {sections.length === 0 && <span className="text-sm text-ink-3">Headings like [Verse 1] or [Chorus] will show here.</span>}
              </div>
            </div>

            <div>
              <SequenceEditor sections={sections} value={sequence} onChange={setSequence} />
              {missingInSequence.length > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                  <TriangleAlert size={13} /> No longer in the lyrics, so they will be dropped when you save: {missingInSequence.join(", ")}
                </p>
              )}
            </div>

            <div className="min-h-0">
              <h3 className="panel-title">
                Slides <span className="font-normal text-ink-3">{slides.length}</span>
              </h3>
              <ol className="grid grid-cols-2 gap-3">
                {slides.map((slide) => (
                  <li key={slide.key}>
                    <div className="aspect-video overflow-hidden rounded-md ring-1 ring-line">
                      <SlideView slide={slide} theme={previewTheme} logo={logo} />
                    </div>
                    <div className="mt-1 truncate text-xs text-ink-3">{slide.label}</div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}