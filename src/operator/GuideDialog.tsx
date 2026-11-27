import { ArrowRight, BookOpen, Compass, Download, Eye, ListMusic, MonitorPlay, Music, Settings2, Smartphone, type LucideIcon } from "lucide-react";
import { Modal } from "../components/ui";
import { tk, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";

const STEPS: { icon: LucideIcon; title: MessageKey; text: MessageKey }[] = [
  { icon: Music, title: "guide.libraryTitle", text: "guide.libraryText" },
  { icon: ListMusic, title: "guide.orderTitle", text: "guide.orderText" },
  { icon: Eye, title: "guide.hideTitle", text: "guide.hideText" },
  { icon: MonitorPlay, title: "guide.presentTitle", text: "guide.presentText" },
  { icon: Smartphone, title: "guide.remoteTitle", text: "guide.remoteText" },
  { icon: Settings2, title: "guide.settingsTitle", text: "guide.settingsText" },
  { icon: Download, title: "guide.backupTitle", text: "guide.backupText" },
];

/** A short tour of the main areas of the app, for people using it for the first time. */
export function GuideDialog({ onClose, onTour }: { onClose: () => void; onTour: () => void }) {
  const t = useT();
  return (
    <Modal title={t("guide.title")} onClose={onClose} wide>
      <button
        className="group mb-4 flex w-full items-center gap-4 rounded-xl border border-accent/40 bg-accent-soft p-4 text-left transition hover:border-accent"
        onClick={onTour}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
          <Compass size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[18px] font-semibold text-ink">{t("tour.start")}</span>
          <span className="block text-sm text-ink-2">{t("tour.startHint")}</span>
        </span>
        <ArrowRight size={20} className="shrink-0 text-accent-text transition-transform group-hover:translate-x-1" />
      </button>
      <p className="mb-4 flex items-start gap-2 text-sm text-ink-2">
        <BookOpen size={16} className="mt-0.5 shrink-0 text-accent-text" />
        {t("guide.intro")}
      </p>
      <ol className="grid gap-3 md:grid-cols-2">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-3 rounded-lg border border-line bg-surface-2 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
              <Icon size={17} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink">
                {i + 1}. {tk(title)}
              </h3>
              <p className="mt-1 text-sm text-ink-2">{tk(text)}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-lg bg-surface-2 p-3 text-sm text-ink-2">{t("guide.tip")}</p>
    </Modal>
  );
}
