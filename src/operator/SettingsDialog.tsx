import { Check, Languages } from "lucide-react";
import { useState } from "react";
import { isReady, LANGUAGES } from "../i18n/core";
import { bold, rich, useT } from "../i18n/react";
import { SlideView } from "../components/SlideView";
import { ConfirmButton, Field, MediaPicker, Modal, ThemeSelect } from "../components/ui";
import { highlightColor } from "../lib/highlight";
import { allThemes, copyTheme, findTheme, fontName, FONTS, themeName } from "../lib/themes";
import type { BackgroundType, FontKey, LogoPosition, ResolvedSlide, Theme } from "../lib/types";
import { useAppStore } from "./appStore";
import { DonatePanel } from "./Donate";
import { BackupPanel } from "./PackDialogs";
import { PinField } from "./PinField";
import { logoSettings } from "./useSlideLook";
import { APP_VERSION } from "../lib/appVersion";

function sampleSlide(t: ReturnType<typeof useT>): ResolvedSlide {
  return {
    key: "sample",
    kind: "song",
    label: t("settings.sampleLabel"),
    lines: t("settings.sampleLines").split("\n"),
    footer: t("settings.sampleFooter"),
  };
}

const POSITIONS: LogoPosition[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
const POSITION_KEYS = {
  "top-left": "settings.topLeft",
  "top-right": "settings.topRight",
  "bottom-left": "settings.bottomLeft",
  "bottom-right": "settings.bottomRight",
} as const;

const BACKGROUNDS = {
  solid: "settings.bgSolid",
  gradient: "settings.bgGradient",
  image: "settings.bgImage",
  video: "settings.bgVideo",
} as const satisfies Record<BackgroundType, string>;

export type SettingsTab = "church" | "language" | "themes" | "remote" | "backup" | "donate";

export function SettingsDialog({ initialTab = "church", onClose }: { initialTab?: SettingsTab; onClose: () => void }) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const t = useT();

  return (
    <Modal title={t("settings.title")} onClose={onClose} wide footer={<><span className="mr-auto text-xs text-ink-3">{t("settings.savedAsYouGo")} · WorshipFree {APP_VERSION}</span><button className="btn btn-primary" onClick={onClose}>{t("common.done")}</button></>}>
      <div className="mb-5 flex flex-wrap gap-x-1 border-b border-line">
        {(
          [
            ["church", t("settings.tabChurch")],
            ["language", t("settings.tabLanguage")],
            ["themes", t("settings.tabThemes")],
            ["remote", t("settings.tabRemote")],
            ["backup", t("settings.tabBackup")],
            ["donate", t("settings.tabDonate")],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 pb-2 text-sm transition-colors ${tab === value ? "border-accent font-bold text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}
            onClick={() => setTab(value)}
          >
            {/* The globe stays recognisable whatever language the words are in. */}
            {value === "language" && <Languages size={14} aria-hidden />}
            {label}
          </button>
        ))}
      </div>
      {tab === "church" ? (
        <ChurchTab />
      ) : tab === "language" ? (
        <LanguageTab />
      ) : tab === "themes" ? (
        <ThemesTab />
      ) : tab === "remote" ? (
        <RemoteTab />
      ) : tab === "backup" ? (
        <BackupPanel />
      ) : (
        <DonatePanel />
      )}
    </Modal>
  );
}

/** Every language, named in its own words (and in English, for whoever is helping). */
function LanguageTab() {
  const t = useT();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  return (
    <div className="space-y-3">
      <p className="max-w-2xl text-sm text-ink-2">{t("settings.languageHelp")}</p>
      <div role="radiogroup" aria-label={t("settings.tabLanguage")} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {LANGUAGES.map((l) => {
          const on = l.code === language;
          const ready = isReady(l.code);
          return (
            <button
              key={l.code}
              role="radio"
              aria-checked={on}
              disabled={!ready}
              lang={l.code}
              onClick={() => setLanguage(l.code)}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                on ? "border-accent bg-accent-soft" : ready ? "border-line hover:bg-surface-2" : "cursor-not-allowed border-line opacity-60"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm ${on ? "font-bold text-accent-text" : "text-ink"}`}>{l.name}</span>
                <span className="block truncate text-xs text-ink-3" lang="en">
                  {l.english}
                </span>
              </span>
              {on && <Check size={16} className="shrink-0 text-accent-text" aria-hidden />}
              {!ready && (
                <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-ink-3">{t("settings.languageSoon")}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RemoteTab() {
  const t = useT();
  return (
    <div className="max-w-md space-y-3">
      <PinField />
      <p className="text-sm text-ink-2">{rich(t("settings.remoteHelp"), bold)}</p>
    </div>
  );
}

function ChurchTab() {
  const church = useAppStore((s) => s.church);
  const themes = useAppStore((s) => s.themes);
  const updateChurch = useAppStore((s) => s.updateChurch);
  const theme = findTheme(church.defaultThemeId, themes);
  const t = useT();
  const sample = sampleSlide(t);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <Field label={t("settings.churchName")}>
          <input className="field" value={church.name} onChange={(e) => updateChurch({ name: e.target.value })} />
        </Field>
        <Field label={t("settings.logo")}>
          <MediaPicker
            accept="image"
            mediaId={church.logoMediaId}
            name={church.logoName}
            onChange={(info) => updateChurch({ logoMediaId: info.id, logoName: info.name })}
            onClear={() => updateChurch({ logoMediaId: undefined, logoName: undefined })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("settings.logoPosition")}>
            <select
              className="field"
              value={church.logoPosition}
              onChange={(e) => updateChurch({ logoPosition: e.target.value as LogoPosition })}
            >
              {POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {t(POSITION_KEYS[p])}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("settings.logoSize", { percent: church.logoSize })}>
            <input
              type="range"
              min={4}
              max={30}
              value={church.logoSize}
              onChange={(e) => updateChurch({ logoSize: Number(e.target.value) })}
              className="w-full accent-accent"
            />
          </Field>
          <Field label={t("settings.logoOpacity", { percent: Math.round(church.logoOpacity * 100) })}>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(church.logoOpacity * 100)}
              onChange={(e) => updateChurch({ logoOpacity: Number(e.target.value) / 100 })}
              className="w-full accent-accent"
            />
          </Field>
          <Field label={t("settings.ccli")}>
            <input
              className="field"
              value={church.ccliLicence ?? ""}
              onChange={(e) => updateChurch({ ccliLicence: e.target.value.replace(/[^0-9]/g, "") || undefined })}
              inputMode="numeric"
              placeholder={t("settings.ccliPlaceholder")}
            />
          </Field>
        </div>
        <Field label={t("settings.defaultTheme")}>
          <ThemeSelect themes={themes} value={church.defaultThemeId} onChange={(id) => id && updateChurch({ defaultThemeId: id })} />
        </Field>
        <p className="text-xs text-ink-3">{rich(t("settings.logoHelp"), bold)}</p>
      </div>
      <div className="space-y-3">
        <div className="panel-title">{t("common.preview")}</div>
        <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={sample} theme={theme} logo={logoSettings(church)} />
        </div>
        <div className="panel-title">{t("settings.logoScreen")}</div>
        <div className="aspect-video w-1/2 overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={sample} screen="logo" theme={theme} logo={logoSettings(church)} />
        </div>
      </div>
    </div>
  );
}

function ThemesTab() {
  const custom = useAppStore((s) => s.themes);
  const church = useAppStore((s) => s.church);
  const saveTheme = useAppStore((s) => s.saveTheme);
  const deleteTheme = useAppStore((s) => s.deleteTheme);
  const themes = allThemes(custom);
  const [selectedId, setSelectedId] = useState(church.defaultThemeId);
  const theme = findTheme(selectedId, custom);
  const t = useT();

  const duplicate = (source: Theme) => {
    const copy = copyTheme(source, crypto.randomUUID());
    saveTheme(copy);
    setSelectedId(copy.id);
  };

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1fr)]">
      <ul className="space-y-1">
        {themes.map((th) => (
          <li key={th.id}>
            <button
              className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${th.id === theme.id ? "bg-accent-soft font-bold text-accent-text" : "text-ink hover:bg-surface-2"}`}
              onClick={() => setSelectedId(th.id)}
            >
              <span className="h-6 w-10 shrink-0 overflow-hidden rounded ring-1 ring-black/10 dark:ring-white/15">
                <span className="block h-full w-full" style={{ background: swatch(th) }} />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">{themeName(th)}</span>
              {th.builtIn && <span className="shrink-0 text-[11px] font-normal text-ink-3">{t("settings.builtIn")}</span>}
            </button>
          </li>
        ))}
      </ul>

      <div className="space-y-3">
        {theme.builtIn ? (
          <div className="space-y-3 rounded-lg border border-line bg-surface-2 p-4 text-sm text-ink-2">
            <p>{rich(t("settings.builtInHelp", { name: themeName(theme) }), bold)}</p>
            <button className="btn btn-primary" onClick={() => duplicate(theme)}>
              {t("settings.makeCopy")}
            </button>
          </div>
        ) : (
          <ThemeForm theme={theme} onChange={saveTheme} />
        )}
        {!theme.builtIn && (
          <div className="flex gap-2">
            <button className="btn" onClick={() => duplicate(theme)}>
              {t("common.duplicate")}
            </button>
            <ConfirmButton
              onConfirm={() => {
                deleteTheme(theme.id);
                setSelectedId(church.defaultThemeId);
              }}
              heading={t("confirm.deleteNamed", { name: theme.name || t("common.untitled") })}
              message={t("confirm.themeText")}
            >
              {t("common.delete")}
            </ConfirmButton>
          </div>
        )}
      </div>

      <div>
        <div className="panel-title">{t("common.preview")}</div>
        <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={sampleSlide(t)} theme={theme} logo={logoSettings(church)} />
        </div>
      </div>
    </div>
  );
}

function ThemeForm({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  const bg = theme.background;
  const text = theme.text;
  const setBg = (changes: Partial<Theme["background"]>) => onChange({ ...theme, background: { ...bg, ...changes } });
  const setText = (changes: Partial<Theme["text"]>) => onChange({ ...theme, text: { ...text, ...changes } });
  const t = useT();

  return (
    <div className="space-y-3">
      <Field label={t("common.name")}>
        <input className="field" value={theme.name} onChange={(e) => onChange({ ...theme, name: e.target.value })} />
      </Field>

      <Field label={t("settings.background")}>
        <select className="field" value={bg.type} onChange={(e) => setBg({ type: e.target.value as BackgroundType })}>
          {(Object.keys(BACKGROUNDS) as BackgroundType[]).map((b) => (
            <option key={b} value={b}>
              {t(BACKGROUNDS[b])}
            </option>
          ))}
        </select>
      </Field>

      {(bg.type === "solid" || bg.type === "gradient") && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label={bg.type === "gradient" ? t("settings.from") : t("common.colour")}>
            <input type="color" value={bg.color} onChange={(e) => setBg({ color: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
          </Field>
          {bg.type === "gradient" && (
            <>
              <Field label={t("settings.to")}>
                <input type="color" value={bg.color2} onChange={(e) => setBg({ color2: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
              </Field>
              <Field label={t("settings.angle", { degrees: bg.angle })} className="flex-1">
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={bg.angle}
                  onChange={(e) => setBg({ angle: Number(e.target.value) })}
                  className="w-full accent-accent"
                />
              </Field>
            </>
          )}
        </div>
      )}

      {(bg.type === "image" || bg.type === "video") && (
        <>
          <MediaPicker
            accept={bg.type}
            mediaId={bg.mediaId}
            name={bg.mediaName}
            onChange={(info) => setBg({ mediaId: info.id, mediaName: info.name })}
          />
          <Field label={t("settings.darken", { percent: Math.round(bg.overlay * 100) })}>
            <input
              type="range"
              min={0}
              max={90}
              value={Math.round(bg.overlay * 100)}
              onChange={(e) => setBg({ overlay: Number(e.target.value) / 100 })}
              className="w-full accent-accent"
            />
          </Field>
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("common.font")}>
          <select className="field" value={text.font} onChange={(e) => setText({ font: e.target.value as FontKey })}>
            {FONTS.map((f) => (
              <option key={f} value={f}>
                {fontName(f)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("settings.textColour")}>
          <input type="color" value={text.color} onChange={(e) => setText({ color: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
        </Field>
        <Field label={t("settings.sungColour")}>
          <div className="flex items-center gap-2">
            <input type="color" value={highlightColor(theme)} onChange={(e) => setText({ highlight: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
            {text.highlight && (
              <button type="button" className="btn" onClick={() => setText({ highlight: undefined })}>
                {t("settings.sungColourAuto")}
              </button>
            )}
          </div>
        </Field>
        <Field label={t("settings.alignment")}>
          <select className="field" value={text.align} onChange={(e) => setText({ align: e.target.value as "left" | "center" })}>
            <option value="center">{t("common.centre")}</option>
            <option value="left">{t("common.left")}</option>
          </select>
        </Field>
        <Field label={t("settings.textSize", { percent: Math.round(text.scale * 100) })}>
          <input
            type="range"
            min={60}
            max={140}
            value={Math.round(text.scale * 100)}
            onChange={(e) => setText({ scale: Number(e.target.value) / 100 })}
            className="w-full accent-accent"
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-ink">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={text.shadow} onChange={(e) => setText({ shadow: e.target.checked })} /> {t("settings.textShadow")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={text.uppercase} onChange={(e) => setText({ uppercase: e.target.checked })} /> {t("settings.capitals")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={theme.showLogo} onChange={(e) => onChange({ ...theme, showLogo: e.target.checked })} />{" "}
          {t("settings.showLogo")}
        </label>
      </div>
    </div>
  );
}

function swatch(theme: Theme): string {
  const bg = theme.background;
  if (bg.type === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.color}, ${bg.color2})`;
  if (bg.type === "image" || bg.type === "video") return "repeating-linear-gradient(45deg,#334155 0 4px,#1e293b 4px 8px)";
  return bg.color;
}
