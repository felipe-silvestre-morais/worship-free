import { useState } from "react";
import { SlideView } from "../components/SlideView";
import { ConfirmButton, Field, MediaPicker, Modal, ThemeSelect } from "../components/ui";
import { allThemes, copyTheme, findTheme, FONT_NAMES } from "../lib/themes";
import type { BackgroundType, FontKey, LogoPosition, ResolvedSlide, Theme } from "../lib/types";
import { useAppStore } from "./appStore";
import { logoSettings } from "./useSlideLook";

const SAMPLE: ResolvedSlide = {
  key: "sample",
  kind: "song",
  label: "Verse 1",
  lines: ["This is how your lyrics", "will look on the screen,", "with the theme and logo", "you choose here"],
  footer: "Song title, Author. © 2024 Publisher. CCLI Song #1234567",
};

const POSITIONS: { value: LogoPosition; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-right", label: "Bottom right" },
];

const BACKGROUNDS: { value: BackgroundType; label: string }[] = [
  { value: "solid", label: "Solid colour" },
  { value: "gradient", label: "Gradient" },
  { value: "image", label: "Image" },
  { value: "video", label: "Looping video" },
];

export type SettingsTab = "church" | "themes";

export function SettingsDialog({ initialTab = "church", onClose }: { initialTab?: SettingsTab; onClose: () => void }) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  return (
    <Modal title="Church and themes" onClose={onClose} wide footer={<><span className="mr-auto text-xs text-ink-3">Changes are saved as you make them.</span><button className="btn btn-primary" onClick={onClose}>Done</button></>}>
      <div className="mb-5 flex gap-1 border-b border-line">
        {(
          [
            ["church", "Church & logo"],
            ["themes", "Themes & backgrounds"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={`-mb-px border-b-2 px-3 pb-2 text-sm transition-colors ${tab === value ? "border-accent font-bold text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "church" ? <ChurchTab /> : <ThemesTab />}
      
    </Modal>
  );
}

function ChurchTab() {
  const church = useAppStore((s) => s.church);
  const themes = useAppStore((s) => s.themes);
  const updateChurch = useAppStore((s) => s.updateChurch);
  const theme = findTheme(church.defaultThemeId, themes);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <Field label="Church name (shown on the logo screen when there is no logo)">
          <input className="field" value={church.name} onChange={(e) => updateChurch({ name: e.target.value })} />
        </Field>
        <Field label="Logo (PNG with a transparent background looks best)">
          <MediaPicker
            accept="image"
            mediaId={church.logoMediaId}
            name={church.logoName}
            onChange={(info) => updateChurch({ logoMediaId: info.id, logoName: info.name })}
            onClear={() => updateChurch({ logoMediaId: undefined, logoName: undefined })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Logo position">
            <select
              className="field"
              value={church.logoPosition}
              onChange={(e) => updateChurch({ logoPosition: e.target.value as LogoPosition })}
            >
              {POSITIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Logo size: ${church.logoSize}% of screen height`}>
            <input
              type="range"
              min={4}
              max={30}
              value={church.logoSize}
              onChange={(e) => updateChurch({ logoSize: Number(e.target.value) })}
              className="w-full accent-accent"
            />
          </Field>
          <Field label={`Logo opacity: ${Math.round(church.logoOpacity * 100)}%`}>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(church.logoOpacity * 100)}
              onChange={(e) => updateChurch({ logoOpacity: Number(e.target.value) / 100 })}
              className="w-full accent-accent"
            />
          </Field>
          <Field label="CCLI licence number">
            <input
              className="field"
              value={church.ccliLicence ?? ""}
              onChange={(e) => updateChurch({ ccliLicence: e.target.value.replace(/[^0-9]/g, "") || undefined })}
              inputMode="numeric"
              placeholder="Added to song credits"
            />
          </Field>
        </div>
        <Field label="Default theme (used unless a playlist, song or slide picks another)">
          <ThemeSelect themes={themes} value={church.defaultThemeId} onChange={(id) => id && updateChurch({ defaultThemeId: id })} />
        </Field>
        <p className="text-xs text-ink-3">
          The logo appears in the corner of slides whose theme has “Show church logo” ticked, and fills the screen when you
          press <b>L</b>.
        </p>
      </div>
      <div className="space-y-3">
        <div className="panel-title">Preview</div>
        <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={SAMPLE} theme={theme} logo={logoSettings(church)} />
        </div>
        <div className="panel-title">Logo screen (L)</div>
        <div className="aspect-video w-1/2 overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={SAMPLE} screen="logo" theme={theme} logo={logoSettings(church)} />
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

  const duplicate = (source: Theme) => {
    const copy = copyTheme(source, crypto.randomUUID());
    saveTheme(copy);
    setSelectedId(copy.id);
  };

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1fr)]">
      <ul className="space-y-1">
        {themes.map((t) => (
          <li key={t.id}>
            <button
              className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${t.id === theme.id ? "bg-accent-soft font-bold text-accent-text" : "text-ink hover:bg-surface-2"}`}
              onClick={() => setSelectedId(t.id)}
            >
              <span className="h-6 w-10 shrink-0 overflow-hidden rounded ring-1 ring-black/10 dark:ring-white/15">
                <span className="block h-full w-full" style={{ background: swatch(t) }} />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">{t.name}</span>
              {t.builtIn && <span className="text-[11px] font-normal text-ink-3">Built in</span>}
            </button>
          </li>
        ))}
      </ul>

      <div className="space-y-3">
        {theme.builtIn ? (
          <div className="space-y-3 rounded-lg border border-line bg-surface-2 p-4 text-sm text-ink-2">
            <p>
              <b>{theme.name}</b> is a built-in theme. Make a copy to change its background, colours or fonts.
            </p>
            <button className="btn btn-primary" onClick={() => duplicate(theme)}>
              Make an editable copy
            </button>
          </div>
        ) : (
          <ThemeForm theme={theme} onChange={saveTheme} />
        )}
        {!theme.builtIn && (
          <div className="flex gap-2">
            <button className="btn" onClick={() => duplicate(theme)}>
              Duplicate
            </button>
            <ConfirmButton
              onConfirm={() => {
                deleteTheme(theme.id);
                setSelectedId(church.defaultThemeId);
              }}
              confirmLabel="Delete theme?"
            >
              Delete
            </ConfirmButton>
          </div>
        )}
      </div>

      <div>
        <div className="panel-title">Preview</div>
        <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
          <SlideView slide={SAMPLE} theme={theme} logo={logoSettings(church)} />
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

  return (
    <div className="space-y-3">
      <Field label="Name">
        <input className="field" value={theme.name} onChange={(e) => onChange({ ...theme, name: e.target.value })} />
      </Field>

      <Field label="Background">
        <select className="field" value={bg.type} onChange={(e) => setBg({ type: e.target.value as BackgroundType })}>
          {BACKGROUNDS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
      </Field>

      {(bg.type === "solid" || bg.type === "gradient") && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label={bg.type === "gradient" ? "From" : "Colour"}>
            <input type="color" value={bg.color} onChange={(e) => setBg({ color: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
          </Field>
          {bg.type === "gradient" && (
            <>
              <Field label="To">
                <input type="color" value={bg.color2} onChange={(e) => setBg({ color2: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
              </Field>
              <Field label={`Angle ${bg.angle}°`} className="flex-1">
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
          <Field label={`Darken for readability: ${Math.round(bg.overlay * 100)}%`}>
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
        <Field label="Font">
          <select className="field" value={text.font} onChange={(e) => setText({ font: e.target.value as FontKey })}>
            {(Object.keys(FONT_NAMES) as FontKey[]).map((f) => (
              <option key={f} value={f}>
                {FONT_NAMES[f]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Text colour">
          <input type="color" value={text.color} onChange={(e) => setText({ color: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-line bg-surface p-1" />
        </Field>
        <Field label="Alignment">
          <select className="field" value={text.align} onChange={(e) => setText({ align: e.target.value as "left" | "center" })}>
            <option value="center">Centre</option>
            <option value="left">Left</option>
          </select>
        </Field>
        <Field label={`Text size: ${Math.round(text.scale * 100)}%`}>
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
          <input type="checkbox" checked={text.shadow} onChange={(e) => setText({ shadow: e.target.checked })} /> Text shadow
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={text.uppercase} onChange={(e) => setText({ uppercase: e.target.checked })} /> Capitals
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={theme.showLogo} onChange={(e) => onChange({ ...theme, showLogo: e.target.checked })} />{" "}
          Show church logo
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
