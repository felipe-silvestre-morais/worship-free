// React side of the translations: components that call useT() show the new language as soon as
// it is changed in Settings.

import { Fragment, type ReactNode } from "react";
import { useStore } from "zustand";
import { locale, t, type Lang } from "./core";

/** The translate function; the component redraws when the language changes. */
export function useT(): typeof t {
  useStore(locale, (s) => s.lang);
  return t;
}

export function useLang(): Lang {
  return useStore(locale, (s) => s.lang);
}

/**
 * A translated sentence with marked-up parts, e.g. "Press <b>L</b> to show the logo": each
 * `<name>…</name>` is drawn by `tags[name]`. Unknown tags are shown as plain text.
 */
export function rich(text: string, tags: Record<string, (children: string) => ReactNode>): ReactNode {
  const out: ReactNode[] = [];
  const pattern = /<(\w+)>(.*?)<\/\1>/gs;
  let last = 0;
  let n = 0;
  for (const match of text.matchAll(pattern)) {
    const [whole, name, inner] = match;
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const draw = tags[name];
    out.push(<Fragment key={n++}>{draw ? draw(inner) : inner}</Fragment>);
    last = at + whole.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** The usual bold part: `rich(text, bold)`. */
export const bold = { b: (s: string) => <b>{s}</b> };
