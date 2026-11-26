import { Modal } from "../components/ui";
import { SHORTCUTS } from "../lib/keys";
import { tk } from "../i18n/core";
import { useT } from "../i18n/react";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Modal title={t("keys.title")} onClose={onClose}>
      <dl className="divide-y divide-line">
        {SHORTCUTS.map(([keys, description]) => (
          <div key={keys} className="grid grid-cols-[11rem_1fr] items-center gap-4 py-2">
            <dt className="flex flex-wrap gap-1">
              {keys
                .split(/\s{2,}/)
                .filter((k) => k !== "/")
                .map((k) => (
                  <kbd
                    key={k}
                    className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line-strong border-b-2 bg-surface-2 px-1.5 text-xs font-bold text-ink"
                  >
                    {k}
                  </kbd>
                ))}
            </dt>
            <dd className="text-sm text-ink-2">{tk(description)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 rounded-lg bg-surface-2 p-3 text-sm text-ink-2">{t("keys.note")}</p>
    </Modal>
  );
}
