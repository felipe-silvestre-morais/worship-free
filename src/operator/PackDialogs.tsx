import { Archive, Check as Tick, Download, ExternalLink, FolderOpen, Library, Music, PackageOpen, Share2, Undo2 } from "lucide-react";
import { allTags } from "../lib/library";
import { formatDate, formatList, t } from "../i18n/core";
import { bold, rich, useT } from "../i18n/react";
import { useEffect, useMemo, useState } from "react";
import { ConfirmButton, Modal } from "../components/ui";
import type { Pack } from "../lib/pack";
import { planImport, selectSongPackage, type Choice, type ConflictKind, type SongPackageSource } from "../lib/packImport";
import { useAppStore } from "./appStore";
import { HYMNS_URL, openWebPage } from "./webPages";
import { useStore } from "zustand";
import { BUNDLED_PACKS, bundledStatus, backupName, choosePackFile, openBundledPack, exportPack, exportSongPackage, importPack, lastUndo, libraryOf, packInbox, undoImport, undoVersion, busyStore, type UndoCopy } from "./packFiles";

const KINDS: ConflictKind[] = ["song", "theme", "playlist", "slide", "template", "list"];

/** "3 songs", "1 theme"… in the app's language. */
export function countOf(kind: ConflictKind, count: number): string {
  switch (kind) {
    case "song":
      return t("count.song", { count });
    case "theme":
      return t("count.theme", { count });
    case "playlist":
      return t("count.playlist", { count });
    case "slide":
      return t("count.slide", { count });
    case "template":
      return t("count.template", { count });
    case "list":
      return t("count.list", { count });
  }
}

const zeroCounts = () => Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<ConflictKind, number>;

function countsText(counts: Record<ConflictKind, number>): string {
  const parts = KINDS.filter((k) => counts[k] > 0).map((k) => countOf(k, counts[k]));
  return parts.length > 0 ? formatList(parts) : t("import.nothing");
}

const whenText = (at: string | number) => formatDate(new Date(at), { dateStyle: "medium", timeStyle: "short" });

// ---------------------------------------------------------------------------
// Settings → Backup & sharing
// ---------------------------------------------------------------------------

export function BackupPanel() {
  const state = useAppStore();
  const [status, setStatus] = useState<string>();
  const [busy, setBusy] = useState(false);
  const undoRevision = useStore(undoVersion, (s) => s.n);
  const installedPacks = useStore(bundledStatus, (s) => s.installed);
  const [undo, setUndo] = useState<UndoCopy>();
  useEffect(() => {
    let alive = true;
    void lastUndo().then((copy) => alive && setUndo(copy));
    return () => {
      alive = false;
    };
  }, [undoRevision]);

  // What to share
  const [playlistIds, setPlaylistIds] = useState<string[]>([state.activePlaylistId]);
  const [allSongs, setAllSongs] = useState(false);
  const [themes, setThemes] = useState(false);
  const [slideLibrary, setSlideLibrary] = useState(false);
  const [templates, setTemplates] = useState(false);
  const [church, setChurch] = useState(false);
  const [name, setName] = useState("");
  const nothing = playlistIds.length === 0 && !allSongs && !themes && !slideLibrary && !templates && !church;
  useT();

  const run = async (work: () => Promise<boolean>, done: string) => {
    setBusy(true);
    setStatus(t("backup.preparing"));
    try {
      setStatus((await work()) ? done : undefined);
    } catch (e) {
      setStatus(t("backup.saveFailed", { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const backUp = () => run(() => exportPack({ everything: true, playlistIds: [], allSongs: true, themes: true, slideLibrary: true, templates: true, church: true }, backupName()), t("backup.saved"));
  const share = () => {
    const first = state.playlists.find((p) => playlistIds.includes(p.id));
    const title = name.trim() || first?.name || t("pack.defaultTitle");
    return run(() => exportPack({ everything: false, playlistIds, allSongs, themes, slideLibrary, templates, church }, title), t("backup.packSaved"));
  };
  const toggle = (id: string) => setPlaylistIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const custom = state.themes.filter((t) => !t.builtIn);

  // Song package
  const tags = useMemo(() => allTags(state.songs), [state.songs]);
  const [source, setSource] = useState("all");
  const packageSource = (): SongPackageSource =>
    source.startsWith("list:") ? { by: "list", listId: source.slice(5) } : source.startsWith("tag:") ? { by: "tag", tag: source.slice(4) } : { by: "all" };
  const sourceName = source.startsWith("list:")
    ? (state.songLists.find((l) => l.id === source.slice(5))?.name ?? t("backup.songs"))
    : source.startsWith("tag:")
      ? source.slice(4)
      : t("backup.songs");
  const packageCount = useMemo(() => selectSongPackage(libraryOf(state), packageSource()).songs.length, [state, source]); // eslint-disable-line react-hooks/exhaustive-deps
  const [packageName, setPackageName] = useState("");
  const savePackage = () =>
    run(() => exportSongPackage(packageSource(), packageName.trim() || sourceName), t("backup.packageSaved", { count: packageCount }));

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-6">
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-bold text-ink">
            <Archive size={16} /> {t("backup.everythingHeading")}
          </h3>
          <p className="text-sm text-ink-2">{rich(t("backup.everythingText"), bold)}</p>
          <button className="btn btn-primary" onClick={backUp} disabled={busy}>
            <Archive size={15} /> {t("backup.everythingButton")}
          </button>
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-bold text-ink">
            <Library size={16} /> {t("bundled.heading")}
          </h3>
          <p className="text-sm text-ink-2">{t("bundled.text")}</p>
          {BUNDLED_PACKS.map((pack) => {
            const installed = installedPacks.includes(pack.id);
            return (
            <div key={pack.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                <Music size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{t("bundled.hymnsTitle")}</span>
                <span className="block text-xs text-ink-3">{t("bundled.hymnsText", { count: pack.songs })}</span>
              </span>
              {installed ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-accent-text">
                  <Tick size={15} /> {t("bundled.installed")}
                </span>
              ) : (
                <button className="btn btn-primary" onClick={() => void openBundledPack(pack)} disabled={busy}>
                  <Download size={15} /> {t("import.install")}
                </button>
              )}
            </div>
            );
          })}
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-bold text-ink">
            <Music size={16} /> {t("hymns.title")}
          </h3>
          <p className="text-sm text-ink-2">{t("hymns.text")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn" onClick={() => void openWebPage(HYMNS_URL)}>
              <Download size={15} /> {t("hymns.button")} <ExternalLink size={13} className="opacity-70" />
            </button>
            <span className="text-xs text-ink-3">{t("donate.opensBrowser")}</span>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-bold text-ink">
            <PackageOpen size={16} /> {t("backup.openHeading")}
          </h3>
          <p className="text-sm text-ink-2">{t("backup.openText")}</p>
          <button className="btn" onClick={() => void choosePackFile()} disabled={busy}>
            <FolderOpen size={15} /> {t("backup.openButton")}
          </button>
          {undo && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ink-3">
              <ConfirmButton
                className="btn btn-ghost h-8 text-xs"
                heading={t("backup.undoConfirm")}
                message={t("confirm.undoText")}
                confirmLabel={t("backup.undoButton")}
                onConfirm={() =>
                  void undoImport().then((ok) => setStatus(ok ? t("backup.undone") : t("backup.nothingToUndo")))
                }
              >
                <Undo2 size={14} /> {t("backup.undoButton")}
              </ConfirmButton>
              <span>
                {t("common.quoted", { text: undo.title })}, {whenText(undo.at)}
              </span>
            </div>
          )}
        </section>
        {status && <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-ink">{status}</p>}
      </div>

      <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold text-ink">
          <Music size={16} /> {t("backup.packageHeading")}
        </h3>
        <p className="text-sm text-ink-2">{t("backup.packageText")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-[13px] font-bold text-ink-2">{t("backup.songs")}</span>
            <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="all">{t("backup.allSongsCount", { count: state.songs.length })}</option>
              {state.songLists.length > 0 && (
                <optgroup label={t("backup.aSongList")}>
                  {state.songLists.map((l) => (
                    <option key={l.id} value={`list:${l.id}`}>
                      {l.name || t("lists.untitled")} ({l.songIds.length})
                    </option>
                  ))}
                </optgroup>
              )}
              {tags.length > 0 && (
                <optgroup label={t("backup.withTag")}>
                  {tags.map((tag) => (
                    <option key={tag} value={`tag:${tag}`}>
                      {tag}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-bold text-ink-2">{t("backup.fileName")}</span>
            <input className="field" value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder={sourceName} />
          </label>
        </div>
        <button className="btn" onClick={savePackage} disabled={busy || packageCount === 0}>
          <Music size={15} /> {t("backup.packageButton", { count: packageCount })}
        </button>
      </section>

      <section className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold text-ink">
          <Share2 size={16} /> {t("backup.shareHeading")}
        </h3>
        <p className="text-sm text-ink-2">{t("backup.shareText")}</p>
        <div>
          <div className="mb-1 text-[13px] font-bold text-ink-2">{t("backup.playlists")}</div>
          <div className="max-h-40 space-y-1 overflow-auto rounded-md border border-line p-2 text-sm">
            {state.playlists.map((p) => (
              <label key={p.id} className="flex items-center gap-2">
                <input type="checkbox" checked={playlistIds.includes(p.id)} onChange={() => toggle(p.id)} />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="shrink-0 text-xs text-ink-3">{t("count.item", { count: p.items.length })}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-1 text-sm text-ink">
          <Check value={allSongs} onChange={setAllSongs} label={t("backup.allSongsAndLists", { count: state.songs.length })} />
          <Check value={themes} onChange={setThemes} label={t("backup.allThemes", { count: custom.length })} disabled={custom.length === 0} />
          <Check value={slideLibrary} onChange={setSlideLibrary} label={t("backup.savedSlides", { count: state.slideLibrary.length })} disabled={state.slideLibrary.length === 0} />
          <Check value={templates} onChange={setTemplates} label={t("backup.templates", { count: state.templates.length })} disabled={state.templates.length === 0} />
          <Check value={church} onChange={setChurch} label={t("backup.church")} />
        </div>
        <label className="block">
          <span className="mb-1 block text-[13px] font-bold text-ink-2">{t("backup.fileName")}</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={state.playlists.find((p) => playlistIds.includes(p.id))?.name ?? t("pack.defaultTitle")} />
        </label>
        <button className="btn" onClick={share} disabled={busy || nothing}>
          <Share2 size={15} /> {t("backup.shareButton")}
        </button>
      </section>
      </div>
    </div>
  );
}

function Check({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 ${disabled ? "opacity-50" : ""}`}>
      <input type="checkbox" checked={value && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Import preview
// ---------------------------------------------------------------------------

/** Shown when a pack is opened: what is in it, and what to do about things already here. */
export function ImportDialog() {
  const { pack, error } = useStore(packInbox);
  const close = () => packInbox.setState({ pack: undefined, error: undefined }, true);
  const t = useT();
  if (error)
    return (
      <Modal title={t("import.openFailed")} onClose={close} footer={<button className="btn btn-primary" onClick={close}>{t("common.ok")}</button>}>
        <p className="text-sm text-ink-2">{error}</p>
      </Modal>
    );
  return pack ? <ImportPreview key={pack.manifest.createdAt + pack.manifest.title} pack={pack} onClose={close} /> : null;
}

function ImportPreview({ pack, onClose }: { pack: Pack; onClose: () => void }) {
  const current = useAppStore((s) => s.church);
  const isPackage = !!pack.manifest.songPackage;
  const plan = useMemo(() => planImport(libraryOf(), pack.data, isPackage ? "package" : "full"), [pack, isPackage]);
  // One decision for everything that is here already but different. Keeping both loses nothing.
  const [all, setAll] = useState<Choice>("both");
  // A fresh computer (no church name or logo yet) takes the church settings from a backup.
  const [useChurch, setUseChurch] = useState(!!pack.data.church && !current.name && !current.logoMediaId);
  const [done, setDone] = useState<string>();
  const [undone, setUndone] = useState(false);
  const m = pack.manifest;
  const t = useT();

  const differing = zeroCounts();
  for (const c of plan.conflicts) differing[c.kind] += 1;
  const examples = plan.conflicts.slice(0, 4).map((c) => t("common.quoted", { text: c.name || t("common.untitled") }));
  const more = plan.conflicts.length - examples.length;
  const why = isPackage ? t("import.whyPackage") : t("import.whyFull");
  const kindText = isPackage ? "import.kindPackage" : m.everything ? "import.kindBackup" : "import.kindShared";

  const run = async () => {
    try {
      setDone(await importPack(pack, { all, choices: {}, useChurch }));
    } catch (e) {
      setDone(t("import.failed", { error: e instanceof Error ? e.message : String(e) }));
    }
  };

  if (done)
    return (
      <Modal
        title={isPackage ? t("import.installedTitle") : t("import.finishedTitle")}
        onClose={onClose}
        footer={
          <>
            <button
              className="btn btn-ghost mr-auto"
              onClick={() =>
                void undoImport().then((ok) => {
                  setUndone(ok);
                  setDone(ok ? t("import.undone") : t("backup.nothingToUndo"));
                })
              }
              disabled={undone}
            >
              <Undo2 size={15} /> {t("common.undo")}
            </button>
            <button className="btn btn-primary" onClick={onClose}>
              {t("common.done")}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink">{done}</p>
      </Modal>
    );

  return (
    <Modal
      title={isPackage ? t("import.installTitle", { title: m.title }) : t("import.importTitle", { title: m.title })}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs text-ink-3">{t("import.undoNote")}</span>
          <button className="btn" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button className="btn btn-primary" onClick={() => void run()}>
            {isPackage ? t("import.install") : t("import.import")}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-ink-3">
          {t(kindText, { songs: countOf("song", m.counts.songs) })}
          {m.createdAt && t("import.madeOn", { date: whenText(m.createdAt) })}
          {m.counts.media > 0 && t("import.withMedia", { count: m.counts.media })}
          {t("import.sentenceEnd")}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="font-bold text-ink-2">{t("import.new")}</dt>
          <dd className="text-ink">{countsText(plan.added)}</dd>
          <dt className="font-bold text-ink-2">{t("import.alreadyHere")}</dt>
          <dd className="text-ink">
            {countsText(plan.same)} <span className="text-ink-3">{t("import.sameSkipped")}</span>
          </dd>
        </dl>

        {plan.conflicts.length > 0 && (
          <fieldset className="space-y-2 rounded-lg border border-line p-3">
            <legend className="px-1 font-bold text-ink">
              {t("import.differentHeading", { count: plan.conflicts.length, things: countsText(differing) })}
            </legend>
            <p className="text-xs text-ink-3">
              {more > 0
                ? t("import.examplesMore", { why, examples: examples.join(", "), count: more })
                : t("import.examples", { why, examples: examples.join(", ") })}{" "}
              {t("import.whatToDo")}
            </p>
            <label className="flex items-start gap-2">
              <input type="radio" name="all" className="mt-1" checked={all === "both"} onChange={() => setAll("both")} />
              <span>
                <b className="text-ink">{t("import.keepBoth")}</b>
                <span className="block text-xs text-ink-3">{t("import.keepBothText")}</span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" name="all" className="mt-1" checked={all === "replace"} onChange={() => setAll("replace")} />
              <span>
                <b className="text-ink">{t("import.replaceMine")}</b>
                <span className="block text-xs text-ink-3">{t("import.replaceMineText")}</span>
              </span>
            </label>
          </fieldset>
        )}

        {pack.data.church && (
          <label className="flex items-center gap-2 text-ink">
            <input type="checkbox" checked={useChurch} onChange={(e) => setUseChurch(e.target.checked)} />
            {t("import.useChurch")}
            {pack.data.church.name && <span className="text-ink-3">({pack.data.church.name})</span>}
          </label>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

/**
 * Covers the whole app while a pack is opened or imported, so nothing changes underneath.
 * Keys are held back too (no slide changes), and closing the window asks first.
 */
export function BusyOverlay() {
  const busy = useStore(busyStore, (s) => s.busy);
  const t = useT();
  useEffect(() => {
    if (!busy) return;
    const block = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("keydown", block, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy]);
  if (!busy) return null;
  const pct = Math.round(busy.progress * 100);
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/55 p-6 backdrop-blur-[2px]" role="alertdialog" aria-modal="true" aria-busy="true" aria-label={busy.title}>
      <div className="w-full max-w-md space-y-3 rounded-xl bg-surface p-5 shadow-2xl ring-1 ring-line">
        <div className="font-bold text-ink">{busy.title}</div>
        <div
          className="h-2.5 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
        <div className="flex justify-between gap-3 text-xs text-ink-3">
          <span>{busy.step}</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <p className="text-xs text-ink-3">{t("busy.wait")}</p>
      </div>
    </div>
  );
}

