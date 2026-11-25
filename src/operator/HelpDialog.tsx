import { Modal } from "../components/ui";
import { SHORTCUTS } from "../lib/keys";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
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
            <dd className="text-sm text-ink-2">{description}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 rounded-lg bg-surface-2 p-3 text-sm text-ink-2">
        The same keys work in the projector window, so a presentation clicker works wherever the focus is. In a browser,
        double-click the projector window to make it fill the screen.
      </p>
    </Modal>
  );
}
