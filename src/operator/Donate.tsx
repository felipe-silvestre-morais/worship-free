import { ExternalLink, Heart } from "lucide-react";
import { isTauri } from "../lib/bridge";
import { rich, useT } from "../i18n/react";

/**
 * Calvary Church Gorey's online giving page. Leave it empty until the church has one: the
 * Donate button then says the link is coming soon.
 */
export const DONATE_URL = "";

export const CREATOR = "Felipe Silvestre";
export const CHURCH = "Calvary Church, Gorey";
export const CHURCH_PLACE = "Co. Wexford, Ireland";

/** Opens the giving page in the computer's web browser. */
export async function openDonatePage() {
  if (!DONATE_URL) return;
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(DONATE_URL);
  } else {
    window.open(DONATE_URL, "_blank", "noopener,noreferrer");
  }
}

/** The Donate tab in Settings: who made the app, and where gifts go. */
export function DonatePanel() {
  const t = useT();
  const strong = { b: (s: string) => <b className="text-ink">{s}</b> };
  return (
    <div className="max-w-xl space-y-4 text-sm text-ink-2">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <Heart size={20} />
        </span>
        <h3 className="text-lg font-bold text-ink">{t("donate.heading")}</h3>
      </div>
      <p>{rich(t("donate.madeBy", { creator: CREATOR }), strong)}</p>
      <p>{rich(t("donate.giveTo", { church: CHURCH, place: CHURCH_PLACE }), strong)}</p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button className="btn btn-primary" onClick={() => void openDonatePage()} disabled={!DONATE_URL}>
          <Heart size={15} /> {t("donate.button", { church: CHURCH })}
          {DONATE_URL && <ExternalLink size={13} className="opacity-70" />}
        </button>
        <span className="text-xs text-ink-3">{DONATE_URL ? t("donate.opensBrowser") : t("donate.comingSoon")}</span>
      </div>
    </div>
  );
}
