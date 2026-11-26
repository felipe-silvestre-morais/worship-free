import { Field, Segmented } from "../components/ui";
import type { CountdownConfig } from "../lib/types";
import { useT } from "../i18n/react";

/** How long to count down (or until when), the text at the end, and whether to move on. */
export function CountdownFields({
  value,
  onChange,
  allowManual = false,
}: {
  value: CountdownConfig;
  onChange: (countdown: CountdownConfig) => void;
  /** Offer "No countdown" (service start): the end text shows when you press Next. */
  allowManual?: boolean;
}) {
  const set = (changes: Partial<CountdownConfig>) => onChange({ ...value, ...changes });
  const t = useT();
  return (
    <>
      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("countdown.mode")}</span>
        <Segmented
          ariaLabel={t("countdown.mode")}
          value={value.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "duration", label: t("countdown.duration"), title: t("countdown.durationTitle") },
            { value: "until", label: t("countdown.until") },
            ...(allowManual ? [{ value: "manual" as const, label: t("countdown.none"), title: t("countdown.noneHint") }] : []),
          ]}
        />
      </div>
      {value.mode === "manual" ? (
        <p className="text-[13px] text-ink-3">{t("countdown.noneHint")}</p>
      ) : value.mode === "duration" ? (
        <Field label={t("countdown.minutes")}>
          <input
            className="field"
            type="number"
            min={0.5}
            max={180}
            step={0.5}
            value={value.seconds / 60}
            onChange={(e) => set({ seconds: Math.round(Number(e.target.value) * 60) || 0 })}
          />
        </Field>
      ) : (
        <Field label={t("countdown.time")}>
          <input className="field" type="time" value={value.until} onChange={(e) => set({ until: e.target.value })} />
        </Field>
      )}
      <Field label={t("countdown.endText")}>
        <input className="field" value={value.endText ?? ""} onChange={(e) => set({ endText: e.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={value.advance !== false} onChange={(e) => set({ advance: e.target.checked })} />
        {t("countdown.advance")}
      </label>
    </>
  );
}
