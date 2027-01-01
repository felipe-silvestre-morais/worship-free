import { isTauri } from "../lib/bridge";

/** Where the hymns with music are downloaded. The page is docs/hymns.html. */
export const HYMNS_URL = "https://felipe-silvestre-morais.github.io/worship-free-site/hymns.html";

/** Opens a page in the computer's web browser. */
export async function openWebPage(url: string) {
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
