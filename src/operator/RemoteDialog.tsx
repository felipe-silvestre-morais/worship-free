import { Check, Copy, RefreshCw, Smartphone, WifiOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";
import { EmptyState, Modal } from "../components/ui";
import { isTauri } from "../lib/bridge";
import { useAppStore } from "./appStore";
import { PinField } from "./PinField";
import { rich, useT } from "../i18n/react";
import { changeRemote, fetchRemoteInfo, remoteStatus, type RemoteInfo } from "./remoteLink";

/** Turn the phone remote on, and show the QR code to scan. */
export function RemoteDialog({ onClose }: { onClose: () => void }) {
  const phones = useStore(remoteStatus, (s) => s.phones);
  const pin = useAppStore((s) => s.remotePin);
  const [info, setInfo] = useState<RemoteInfo | null | undefined>(undefined);
  const [which, setWhich] = useState(0);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = useT();

  const [error, setError] = useState("");
  const load = useCallback(async () => setInfo(await fetchRemoteInfo()), []);
  useEffect(() => {
    void load();
  }, [load]);

  const update = async (settings: { enabled?: boolean; newLink?: boolean }) => {
    setBusy(true);
    setError("");
    await changeRemote(settings).catch((e: unknown) => setError(String(e)));
    await load();
    setBusy(false);
  };

  const url = info?.urls[which] ?? info?.urls[0];
  const qr = info?.qr[which] ?? info?.qr[0];

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Modal
      title={t("app.remote")}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          {t("common.done")}
        </button>
      }
    >
      {info === undefined ? (
        <p className="py-8 text-center text-sm text-ink-3">{t("remote.checking")}</p>
      ) : info === null ? (
        <EmptyState icon={<WifiOff size={20} />} title={t("remote.unavailableTitle")}>
          {rich(t("remote.unavailableText"), { code: (s) => <code className="kbd">{s}</code> })}
        </EmptyState>
      ) : (
        <div className="space-y-5">
          <label className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-ink">{t("remote.letPhones")}</span>
              <span className="block text-[13px] text-ink-3">
                {info.enabled
                  ? phones === 0
                    ? t("remote.onNone")
                    : t("remote.onSome", { count: phones })
                  : t("remote.off")}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={info.enabled}
              disabled={busy}
              onChange={(e) => void update({ enabled: e.target.checked })}
            />
            <span
              className="relative h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
              aria-hidden
            />
          </label>

          {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

          {info.enabled && info.urls.length === 0 && (
            <EmptyState icon={<WifiOff size={20} />} title={t("remote.noNetworkTitle")}>
              {t("remote.noNetworkText")}
            </EmptyState>
          )}

          {info.enabled && url && qr && (
            <div className="grid items-center gap-5 sm:grid-cols-[13rem_minmax(0,1fr)]">
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(qr)}`}
                alt={t("remote.qrAlt")}
                className="aspect-square w-52 rounded-xl bg-white p-2 ring-1 ring-line"
              />
              <div className="min-w-0 space-y-3 text-sm text-ink-2">
                <ol className="list-decimal space-y-1.5 pl-5">
                  <li>{t("remote.step1")}</li>
                  <li>{t("remote.step2")}</li>
                  <li>{rich(t("remote.step3", { pin }), { b: (s) => <b className="font-mono tracking-wider text-ink">{s}</b> })}</li>
                  <li>{t("remote.step4", { app: isTauri() ? "WorshipFree" : "Node.js" })}</li>
                </ol>
                <div className="flex items-center gap-1.5">
                  <code className="min-w-0 flex-1 truncate rounded-md bg-surface-2 px-2 py-1.5 text-xs text-ink" title={url}>
                    {url}
                  </code>
                  <button className="btn btn-icon" onClick={() => void copy()} title={t("remote.copy")} aria-label={t("remote.copy")}>
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                  </button>
                </div>
                {info.urls.length > 1 && (
                  <label className="block text-xs text-ink-3">
                    {t("remote.otherAddress")}
                    <select className="field mt-1 !h-8 !text-sm" value={which} onChange={(e) => setWhich(Number(e.target.value))}>
                      {info.urls.map((u, i) => (
                        <option key={u} value={i}>
                          {new URL(u).hostname}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button className="btn" disabled={busy} onClick={() => void update({ newLink: true })} title={t("remote.newLinkTitle")}>
                  <RefreshCw size={14} /> {t("remote.newLink")}
                </button>
              </div>
            </div>
          )}

          <details className="rounded-lg border border-line px-4 py-2.5 text-sm">
            <summary className="cursor-pointer font-bold text-ink-2">{t("remote.changePin")}</summary>
            <div className="pt-3 pb-1">
              <PinField id="remote-dialog-pin" />
            </div>
          </details>

          {!info.enabled && (
            <div className="flex items-start gap-3 text-sm text-ink-2">
              <Smartphone size={18} className="mt-0.5 shrink-0 text-ink-3" />
              <p>{t("remote.offHelp")}</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
