import { CHANNELS } from "../components/InfoSlides";
import { Field, MediaPicker, Segmented } from "../components/ui";
import { CONTACT_CHANNELS, type ContactItem, type OfferingItem } from "../lib/types";
import { AccentPicker } from "./AnnouncementsForm";
import { useT } from "../i18n/react";
import { tk } from "../i18n/core";

type OfferingDraft = Omit<OfferingItem, "id">;
type ContactDraft = Omit<ContactItem, "id">;

/** Offering slide: the encouragement, other ways to give, and an optional QR code. */
export function OfferingForm({ draft, update }: { draft: OfferingDraft; update: (changes: Partial<OfferingDraft>) => void }) {
  const t = useT();
  return (
    <div className="space-y-4">
      <Field label={t("form.title")}>
        <input className="field" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder={t("offering.titlePlaceholder")} autoFocus />
      </Field>
      <Field label={t("offering.message")}>
        <textarea className="field h-24 resize-y" value={draft.message} onChange={(e) => update({ message: e.target.value })} />
      </Field>
      <Field label={t("offering.reference")}>
        <input className="field" value={draft.reference ?? ""} onChange={(e) => update({ reference: e.target.value })} placeholder={t("offering.referencePlaceholder")} />
      </Field>
      <Field label={t("offering.details")} hint={t("offering.detailsHint")}>
        <textarea
          className="field h-20 resize-y"
          value={draft.details ?? ""}
          onChange={(e) => update({ details: e.target.value })}
          placeholder={t("offering.detailsPlaceholder")}
        />
      </Field>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("common.qrCode")}</span>
        <Segmented
          ariaLabel={t("common.qrCode")}
          value={draft.qr}
          onChange={(qr) => update({ qr })}
          options={[
            { value: "none", label: t("offering.qrNone") },
            { value: "link", label: t("offering.qrLink"), title: t("offering.qrLinkTitle") },
            { value: "image", label: t("offering.qrImage"), title: t("offering.qrImageTitle") },
          ]}
        />
      </div>
      {draft.qr === "link" && (
        <Field label={t("offering.link")} hint={t("offering.linkHint")}>
          <input className="field" value={draft.link ?? ""} onChange={(e) => update({ link: e.target.value })} placeholder={t("offering.linkPlaceholder")} />
        </Field>
      )}
      {draft.qr === "image" && (
        <MediaPicker
          accept="image"
          mediaId={draft.qrImageId}
          name={draft.qrImageName}
          onChange={(info) => update({ qrImageId: info.id, qrImageName: info.name })}
          onClear={() => update({ qrImageId: undefined, qrImageName: undefined })}
        />
      )}
      {draft.qr !== "none" && (
        <Field label={t("offering.qrLabel")}>
          <input className="field" value={draft.qrLabel ?? ""} onChange={(e) => update({ qrLabel: e.target.value })} placeholder={t("offering.qrLabelPlaceholder")} />
        </Field>
      )}
      <AccentPicker label={t("form.accent")} value={draft.accent} onChange={(accent) => update({ accent })} />
    </div>
  );
}

/** Contact slide: the church's website, email, phone and social media. Empty ones aren't shown. */
export function ContactForm({ draft, update }: { draft: ContactDraft; update: (changes: Partial<ContactDraft>) => void }) {
  const t = useT();
  return (
    <div className="space-y-4">
      <Field label={t("form.title")}>
        <input className="field" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder={t("contact.titlePlaceholder")} autoFocus />
      </Field>
      <Field label={t("contact.message")}>
        <input className="field" value={draft.message ?? ""} onChange={(e) => update({ message: e.target.value })} placeholder={t("contact.messagePlaceholder")} />
      </Field>

      <div>
        <span className="mb-1.5 block text-[13px] font-bold text-ink-2">{t("contact.ways")}</span>
        <p className="mb-2 text-xs text-ink-3">{t("contact.waysHint")}</p>
        <div className="space-y-2">
          {CONTACT_CHANNELS.map((ch) => {
            const { icon: Icon, name, placeholder } = CHANNELS[ch];
            return (
              <label key={ch} className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
                  <Icon size={15} className="shrink-0 text-ink-3" /> <span className="truncate">{tk(name)}</span>
                </span>
                <input
                  className="field"
                  value={draft.channels[ch] ?? ""}
                  onChange={(e) => update({ channels: { ...draft.channels, [ch]: e.target.value } })}
                  placeholder={tk(placeholder)}
                />
              </label>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 text-sm text-ink">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={draft.showLogo} onChange={(e) => update({ showLogo: e.target.checked })} />
          {t("contact.showLogo")}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={draft.websiteQr} onChange={(e) => update({ websiteQr: e.target.checked })} />
          {t("contact.websiteQr")}
        </label>
      </div>
      <AccentPicker label={t("contact.iconColour")} value={draft.accent} onChange={(accent) => update({ accent })} />
    </div>
  );
}
