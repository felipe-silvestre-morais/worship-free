// The app's own words in each language, and the tools to use them: t(), plurals, numbers, dates.
//
// A small typed layer rather than a library: English (locales/en.ts) is the source of truth, so a
// key that doesn't exist, or a missing {placeholder}, is a type error. Every other language must
// have every key (also checked by the compiler), and anything missing at run time falls back to
// English. Plurals use the language's own rules (Intl.PluralRules), so Russian gets its
// one / few / many forms and Chinese has a single form.
//
// Nothing here uses React or the DOM, so the same words work in lib/ code, tests and the
// phone remote page (built on the Node dev server too).

import { createStore } from "zustand/vanilla";
import { de } from "./locales/de";
import { en } from "./locales/en";
import { es } from "./locales/es";
import { fil } from "./locales/fil";
import { fr } from "./locales/fr";
import { hu } from "./locales/hu";
import { id } from "./locales/id";
import { it } from "./locales/it";
import { ko } from "./locales/ko";
import { nl } from "./locales/nl";
import { pl } from "./locales/pl";
import { ptBR } from "./locales/pt-BR";
import { ptPT } from "./locales/pt-PT";
import { ro } from "./locales/ro";
import { ru } from "./locales/ru";
import { sw } from "./locales/sw";
import { uk } from "./locales/uk";
import { zhHans } from "./locales/zh-Hans";
import { zhHant } from "./locales/zh-Hant";

/** The languages the app speaks, each named in its own language (so anyone can find theirs). */
export const LANGUAGES = [
  { code: "en", name: "English", english: "English" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "pt-PT", name: "Português (Portugal)", english: "Portuguese (Portugal)" },
  { code: "pt-BR", name: "Português (Brasil)", english: "Portuguese (Brazil)" },
  { code: "fr", name: "Français", english: "French" },
  { code: "de", name: "Deutsch", english: "German" },
  { code: "it", name: "Italiano", english: "Italian" },
  { code: "nl", name: "Nederlands", english: "Dutch" },
  { code: "pl", name: "Polski", english: "Polish" },
  { code: "ro", name: "Română", english: "Romanian" },
  { code: "hu", name: "Magyar", english: "Hungarian" },
  { code: "ru", name: "Русский", english: "Russian" },
  { code: "uk", name: "Українська", english: "Ukrainian" },
  { code: "zh-Hans", name: "简体中文", english: "Chinese (Simplified)" },
  { code: "zh-Hant", name: "繁體中文", english: "Chinese (Traditional)" },
  { code: "ko", name: "한국어", english: "Korean" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian" },
  { code: "fil", name: "Filipino", english: "Filipino (Tagalog)" },
  { code: "sw", name: "Kiswahili", english: "Swahili" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

/** A language's own name for a code like "pt-BR" (or just "pt"); the code itself if it is not one we know. */
export function languageName(code: string): string {
  const lower = code.toLowerCase();
  const exact = LANGUAGES.find((l) => l.code.toLowerCase() === lower);
  if (exact) return exact.name;
  const base = lower.split(/[-_]/)[0];
  return LANGUAGES.find((l) => l.code.toLowerCase().split("-")[0] === base)?.name ?? code;
}
export const DEFAULT_LANG: Lang = "en";

// ---------------------------------------------------------------------------
// Message types
// ---------------------------------------------------------------------------

type Source = typeof en;
export type MessageKey = keyof Source;

/** Plural forms, as Intl.PluralRules names them. `other` is always needed. */
export type PluralForms = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };

/** What a language file must contain: every English key, as a sentence or as plural forms. */
export type Messages = { [K in MessageKey]: Source[K] extends string ? string : PluralForms };

type Placeholders<S> = S extends `${string}{${infer P}}${infer Rest}` ? P | Placeholders<Rest> : never;
type ParamNames<K extends MessageKey> = Source[K] extends string
  ? Placeholders<Source[K]>
  : "count" | Placeholders<Source[K][keyof Source[K]]>;
export type Params<K extends MessageKey> = { [P in ParamNames<K>]: string | number };
/** A message with placeholders needs its values; one without takes none. */
export type ArgsFor<K extends MessageKey> = [ParamNames<K>] extends [never] ? [] : [params: Params<K>];

const MESSAGES: Record<Lang, Messages> = {
  en,
  es,
  "pt-PT": ptPT,
  "pt-BR": ptBR,
  fr,
  de,
  it,
  nl,
  pl,
  ro,
  hu,
  ru,
  uk,
  "zh-Hans": zhHans,
  "zh-Hant": zhHant,
  ko,
  id,
  fil,
  sw,
};

export const isLang = (value: unknown): value is Lang => typeof value === "string" && value in MESSAGES;

/**
 * Languages whose translation is finished. The others are listed in Settings as "Soon" and
 * can't be picked yet (their files still hold the English words).
 */
const READY: ReadonlySet<Lang> = new Set<Lang>(["en", "de", "pt-BR", "es", "fr", "it", "pt-PT", "nl", "pl", "ro", "ru", "uk"]);
export const isReady = (lang: Lang): boolean => READY.has(lang);

// ---------------------------------------------------------------------------
// The current language
// ---------------------------------------------------------------------------

/** The language the app is shown in. Set from the saved settings (see operator/storage.ts). */
export const locale = createStore<{ lang: Lang }>(() => ({ lang: DEFAULT_LANG }));

export function setLanguage(lang: Lang): void {
  if (locale.getState().lang !== lang) locale.setState({ lang });
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export const getLanguage = (): Lang => locale.getState().lang;

/**
 * The best supported language for a list of language tags (e.g. navigator.languages), or English.
 * "pt-BR" picks Brazilian Portuguese, other Portuguese picks Portugal; "zh-TW", "zh-HK" and
 * "zh-Hant" pick Traditional Chinese, other Chinese picks Simplified; "tl" is Filipino.
 */
export function matchLanguage(tags: readonly string[] | undefined): Lang {
  for (const raw of tags ?? []) {
    const tag = raw.trim().toLowerCase().replace(/_/g, "-");
    if (!tag) continue;
    const [base] = tag.split("-");
    let match: Lang | undefined;
    if (base === "pt") match = /-br\b/.test(tag) ? "pt-BR" : "pt-PT";
    else if (base === "zh") match = /-(hant|tw|hk|mo)\b/.test(tag) ? "zh-Hant" : "zh-Hans";
    else if (base === "tl" || base === "fil") match = "fil";
    else match = LANGUAGES.find((l) => l.code.toLowerCase() === base)?.code;
    // A language that isn't finished yet is skipped: the next one the computer lists may be.
    if (match && isReady(match)) return match;
  }
  return DEFAULT_LANG;
}

/** The computer's own language if the app speaks it, else English. */
export function detectLanguage(): Lang {
  if (typeof navigator === "undefined") return DEFAULT_LANG;
  return matchLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

// ---------------------------------------------------------------------------
// Translating
// ---------------------------------------------------------------------------

const numberFormats = new Map<string, Intl.NumberFormat>();
const pluralRules = new Map<string, Intl.PluralRules>();

function numberFormat(lang: Lang): Intl.NumberFormat {
  let f = numberFormats.get(lang);
  if (!f) numberFormats.set(lang, (f = new Intl.NumberFormat(lang)));
  return f;
}

/** The plural form a number takes in a language ("one", "few", "many", "other"…). */
export function pluralForm(lang: Lang, count: number): Intl.LDMLPluralRule {
  let r = pluralRules.get(lang);
  if (!r) pluralRules.set(lang, (r = new Intl.PluralRules(lang)));
  return r.select(count);
}

function fill(text: string, lang: Lang, params: Record<string, string | number> | undefined): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) return whole;
    return typeof value === "number" ? numberFormat(lang).format(value) : value;
  });
}

/** A message in a given language, English if that language lacks it. */
export function translate<K extends MessageKey>(lang: Lang, key: K, ...args: ArgsFor<K>): string {
  const params = args[0] as Record<string, string | number> | undefined;
  const own = (MESSAGES[lang] as Partial<Messages> | undefined)?.[key];
  const [message, used] = own !== undefined && own !== "" ? [own, lang] : [en[key] as Messages[K], DEFAULT_LANG];
  if (typeof message === "string") return fill(message, used, params);
  const count = Number(params?.count ?? 0);
  const form = message[pluralForm(used, count)] ?? message.other;
  return fill(form, used, params);
}

/** A message in the app's current language. */
export function t<K extends MessageKey>(key: K, ...args: ArgsFor<K>): string {
  return translate(getLanguage(), key, ...args);
}

// ---------------------------------------------------------------------------
// Numbers and dates in the current language
// ---------------------------------------------------------------------------

export const formatNumber = (n: number, options?: Intl.NumberFormatOptions): string =>
  options ? new Intl.NumberFormat(getLanguage(), options).format(n) : numberFormat(getLanguage()).format(n);

export const formatDate = (date: Date | number, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(getLanguage(), options).format(date);

/** "Ruth, Esther and Job", with the language's own word for "and". */
export const formatList = (items: string[]): string =>
  new Intl.ListFormat(getLanguage(), { type: "conjunction" }).format(items);

/** A message whose key is chosen at run time (e.g. from a table of keys). */
export function tk(key: MessageKey, params?: Record<string, string | number>): string {
  return (translate as (lang: Lang, key: MessageKey, params?: Record<string, string | number>) => string)(getLanguage(), key, params);
}

/** Like tk, for a key built from data (e.g. "theme." + id): undefined if there is no such message. */
export function tMaybe(key: string): string | undefined {
  return Object.hasOwn(en, key) ? tk(key as MessageKey) : undefined;
}

/** A message as written in a language file (a sentence, or plural forms), English if missing. */
export function rawMessage<K extends MessageKey>(lang: Lang, key: K): Messages[K] {
  const own = (MESSAGES[lang] as Partial<Messages> | undefined)?.[key];
  return own !== undefined && own !== "" ? (own as Messages[K]) : (en[key] as Messages[K]);
}

/** A message in every language (English first), e.g. to understand words typed in any of them. */
export function everyTranslation(key: MessageKey): string[] {
  return LANGUAGES.map((l) => MESSAGES[l.code][key]).filter((m): m is string => typeof m === "string" && m !== "");
}
