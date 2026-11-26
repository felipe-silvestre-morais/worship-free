import { createLucideIcon, Globe, Mail, MapPin, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import QRCode from "qrcode";
import { useMemo, type CSSProperties } from "react";
import { tk, type MessageKey } from "../i18n/core";
import { useT } from "../i18n/react";
import { CONTACT_CHANNELS, type ContactChannel, type LogoSettings, type ResolvedSlide, type Theme } from "../lib/types";
import { Fit, inkOn, textStyle } from "./RichSlides";
import { useMediaUrl } from "./useMediaUrl";

// Simple outline marks for social media, drawn to match the other icons.
const Instagram = createLucideIcon("instagram", [
  ["rect", { x: "2.5", y: "2.5", width: "19", height: "19", rx: "5.5", key: "frame" }],
  ["circle", { cx: "12", cy: "12", r: "4.3", key: "lens" }],
  ["path", { d: "M17.5 6.5h.01", key: "dot" }],
]);
const Facebook = createLucideIcon("facebook", [
  ["path", { d: "M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z", key: "f" }],
]);
const YouTube = createLucideIcon("youtube", [
  [
    "path",
    {
      d: "M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17",
      key: "screen",
    },
  ],
  ["path", { d: "m10 15 5-3-5-3z", key: "play" }],
]);
const TikTok = createLucideIcon("tiktok", [["path", { d: "M9 12a4 4 0 1 0 4 4V2.5a5 5 0 0 0 5 5", key: "note" }]]);

/** `name` and `placeholder` are message keys; brand names are the same in every language. */
export const CHANNELS: Record<ContactChannel, { icon: LucideIcon; name: MessageKey; placeholder: MessageKey }> = {
  website: { icon: Globe, name: "channel.website", placeholder: "channel.websiteExample" },
  email: { icon: Mail, name: "channel.email", placeholder: "channel.emailExample" },
  phone: { icon: Phone, name: "channel.phone", placeholder: "channel.phoneExample" },
  whatsapp: { icon: MessageCircle, name: "channel.whatsapp", placeholder: "channel.whatsappExample" },
  address: { icon: MapPin, name: "channel.address", placeholder: "channel.addressExample" },
  instagram: { icon: Instagram, name: "channel.instagram", placeholder: "channel.handleExample" },
  facebook: { icon: Facebook, name: "channel.facebook", placeholder: "channel.facebookExample" },
  youtube: { icon: YouTube, name: "channel.youtube", placeholder: "channel.youtubeExample" },
  tiktok: { icon: TikTok, name: "channel.tiktok", placeholder: "channel.handleExample" },
};

/** A QR code drawn as squares, dark on white, so phones can read it from the back of the room. */
export function QrCode({ text, className = "", style }: { text: string; className?: string; style?: CSSProperties }) {
  const path = useMemo(() => {
    try {
      const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
      let d = "";
      for (let y = 0; y < modules.size; y++)
        for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
      return { d, size: modules.size };
    } catch {
      return null;
    }
  }, [text]);
  const t = useT();
  if (!path) return null;
  // One module of white margin on each side (the card around it adds more).
  return (
    <svg viewBox={`-1 -1 ${path.size + 2} ${path.size + 2}`} className={className} style={style} shapeRendering="crispEdges" role="img" aria-label={t("common.qrCode")}>
      <rect x={-1} y={-1} width={path.size + 2} height={path.size + 2} fill="#fff" />
      <path d={path.d} fill="#111" />
    </svg>
  );
}

/** A web address as a full link, for QR codes. */
export function asUrl(address: string): string {
  const a = address.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(a) ? a : `https://${a}`;
}

/** "https://www.church.org/" → "www.church.org": shorter to read on a screen. */
function tidy(channel: ContactChannel, value: string): string {
  const v = value.trim();
  if (channel === "website" || channel === "facebook" || channel === "youtube") return v.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  return v;
}

function QrCard({ children, label, accent }: { children: React.ReactNode; label?: string; accent: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center" style={{ width: "40cqh" }}>
      <div className="w-full rounded-[2.4cqh] bg-white p-[2.2cqh]" style={{ boxShadow: `0 0 0 0.5cqh ${accent}` }}>
        {children}
      </div>
      {label && (
        <div className="mt-[2.4cqh] text-center font-semibold leading-[1.2]" style={{ fontSize: "3.6cqh" }}>
          {label}
        </div>
      )}
    </div>
  );
}

export function OfferingSlide({ slide, theme }: { slide: ResolvedSlide; theme: Theme }) {
  const o = slide.offering!;
  const imageUrl = useMediaUrl(o.qr === "image" ? o.qrImageId : undefined);
  const hasQr = (o.qr === "link" && !!o.link?.trim()) || (o.qr === "image" && !!imageUrl);
  const style: CSSProperties = { ...textStyle(theme), textAlign: hasQr ? "left" : "center" };
  const soft = (pct: number) => `color-mix(in srgb, ${theme.text.color} ${pct}%, transparent)`;

  const words = (
    <Fit maxRatio={0.075} contentKey={JSON.stringify(o) + hasQr + theme.text.font} align={hasQr ? "left" : "center"}>
      <div style={style}>
        {o.title && (
          <div className="font-bold leading-[1.05]" style={{ fontSize: "2.3em" }}>
            {o.title}
          </div>
        )}
        <div className={`my-[0.75em] h-[0.12em] w-[3em] rounded-full ${hasQr ? "" : "mx-auto"}`} style={{ background: o.accent }} />
        {o.message && <div className="leading-[1.35] font-medium whitespace-pre-line">{o.message}</div>}
        {o.reference && (
          <div className="mt-[0.45em] font-semibold opacity-70" style={{ fontSize: "0.8em" }}>
            {o.reference}
          </div>
        )}
        {o.details && (
          <div
            className="mt-[1.1em] inline-block rounded-[0.45em] px-[0.8em] py-[0.55em] leading-[1.35] font-semibold whitespace-pre-line"
            style={{ fontSize: "0.82em", background: soft(9), border: `0.06em solid ${soft(15)}`, textAlign: "left" }}
          >
            {o.details}
          </div>
        )}
      </div>
    </Fit>
  );

  if (!hasQr) return <div className="h-full w-full px-[10%] py-[7%]">{words}</div>;

  return (
    <div className="flex h-full w-full items-center gap-[7cqh] px-[7%] py-[7%]">
      <div className="h-full min-w-0 flex-1">{words}</div>
      <div style={textStyle(theme)}>
        <QrCard label={o.qrLabel} accent={o.accent}>
          {o.qr === "link" ? (
            <QrCode text={asUrl(o.link!)} className="block aspect-square w-full" />
          ) : (
            <img src={imageUrl} alt="" className="block aspect-square w-full object-contain" />
          )}
        </QrCard>
      </div>
    </div>
  );
}

export function ContactSlide({ slide, theme, logo }: { slide: ResolvedSlide; theme: Theme; logo?: LogoSettings }) {
  const c = slide.contact!;
  const t = useT();
  const logoUrl = useMediaUrl(c.showLogo ? logo?.mediaId : undefined);
  const channels = CONTACT_CHANNELS.filter((ch) => c.channels[ch]?.trim());
  const website = c.channels.website?.trim();
  const showQr = c.websiteQr && !!website;
  // The QR code takes width, so next to it one tall column reads bigger than two narrow ones.
  const cols = channels.length > (showQr ? 6 : 4) ? 2 : 1;
  const style: CSSProperties = { ...textStyle(theme), textAlign: "left" };

  return (
    <div className="flex h-full w-full flex-col px-[6.5%] pt-[5.5%] pb-[5%]" style={style}>
      {/* The church, and the heading */}
      <div className="flex shrink-0 items-center gap-[3.5cqh]">
        {c.showLogo && logoUrl && <img src={logoUrl} alt="" className="w-auto shrink-0 object-contain" style={{ height: "15cqh", maxWidth: "35cqw" }} />}
        <div className="min-w-0">
          {c.showLogo && !logoUrl && logo?.churchName && (
            <div className="font-semibold opacity-75" style={{ fontSize: "3.8cqh" }}>
              {logo.churchName}
            </div>
          )}
          {c.title && (
            <div className="font-bold leading-[1.05]" style={{ fontSize: "8.5cqh" }}>
              {c.title}
            </div>
          )}
          {c.message && (
            <div className="mt-[1cqh] font-medium opacity-85" style={{ fontSize: "3.8cqh" }}>
              {c.message}
            </div>
          )}
        </div>
      </div>
      <div className="my-[3.6cqh] h-[0.6cqh] w-[12cqh] shrink-0 rounded-full" style={{ background: c.accent }} />

      {/* How to reach the church */}
      <div className="flex min-h-0 flex-1 items-center gap-[6cqh]">
        <div className="h-full min-w-0 flex-1">
          {channels.length > 0 && (
            <Fit maxRatio={0.085} contentKey={JSON.stringify(c.channels) + cols + showQr + theme.text.font} align="left" fullWidth>
              <div className="grid gap-x-[1.6em] gap-y-[0.65em]" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
                {channels.map((ch) => {
                  const Icon = CHANNELS[ch].icon;
                  return (
                    <div key={ch} className="flex items-center gap-[0.6em]">
                      <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: "1.9em", height: "1.9em", background: c.accent }}>
                        <Icon style={{ width: "55%", height: "55%" }} color={inkOn(c.accent)} strokeWidth={2.1} />
                      </span>
                      <span>
                        <span className="block font-semibold opacity-65" style={{ fontSize: "0.62em", lineHeight: 1.1 }}>
                          {tk(CHANNELS[ch].name)}
                        </span>
                        {/* Never break inside a name or link: the text shrinks instead. Only an address may wrap. */}
                        <span className={`block font-bold leading-[1.15] ${ch === "address" ? "" : "whitespace-nowrap"}`}>{tidy(ch, c.channels[ch]!)}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </Fit>
          )}
        </div>
        {showQr && (
          <QrCard label={t("contact.visitWebsite")} accent={c.accent}>
            <QrCode text={asUrl(website!)} className="block aspect-square w-full" />
          </QrCard>
        )}
      </div>
    </div>
  );
}
