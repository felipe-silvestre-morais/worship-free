import { useState } from "react";
import { useT } from "../i18n/react";
import { DEFAULT_REMOTE_PIN, isValidPin, useAppStore } from "./appStore";

/** The phone remote PIN, saved as soon as it is 4 to 8 digits. */
export function PinField({ id = "remote-pin" }: { id?: string }) {
  const pin = useAppStore((s) => s.remotePin);
  const setPin = useAppStore((s) => s.setRemotePin);
  const [draft, setDraft] = useState(pin);
  const valid = isValidPin(draft);
  const t = useT();

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-bold text-ink-2">
        {t("pin.label")}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          className={`field !w-36 text-center font-mono text-lg tracking-[0.3em] ${valid ? "" : "!border-danger"}`}
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={draft}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "");
            setDraft(next);
            if (isValidPin(next)) setPin(next);
          }}
          onBlur={() => !valid && setDraft(pin)}
          aria-invalid={!valid}
          aria-describedby={`${id}-hint`}
        />
        {pin === DEFAULT_REMOTE_PIN && valid && draft === pin && <span className="text-xs text-ink-3">{t("pin.starting")}</span>}
      </div>
      <p id={`${id}-hint`} className={`mt-1 text-xs ${valid ? "text-ink-3" : "text-danger"}`}>
        {valid ? t("pin.hint") : t("pin.invalid")}
      </p>
    </div>
  );
}
