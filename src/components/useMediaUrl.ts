import { useEffect, useRef, useState } from "react";
import { getMediaUrl, onMediaAdded } from "../lib/media";

/** How many pictures or videos are being read from the media store right now. */
let loading = 0;

/**
 * True while any slide on screen is still waiting for a picture from the media store. A slide draws
 * nothing in a picture's place until it arrives, so the PDF/PowerPoint export checks this before it
 * takes a slide's snapshot (otherwise it can photograph the slide without its picture).
 */
export const mediaLoading = (): boolean => loading > 0;

/**
 * Object URL for a stored image/video, or undefined while loading / if missing. A missing file is
 * looked for again when it is added (in this window or another), so it shows up straight away.
 */
export function useMediaUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string | undefined>();
  // Bumped when a missing file is added, to look for it again.
  const [attempt, setAttempt] = useState(0);
  const shownId = useRef(id);

  useEffect(() => {
    let active = true;
    let found = false;
    // A different picture: don't keep showing the last one while this one loads.
    if (shownId.current !== id) setUrl(undefined);
    shownId.current = id;
    if (!id) return;
    loading++;
    getMediaUrl(id)
      .then((u) => {
        found = !!u;
        if (active) setUrl(u);
      })
      .finally(() => {
        // Let React draw the picture before it counts as loaded.
        requestAnimationFrame(() => loading--);
      });
    const stop = onMediaAdded((added) => {
      if (added === id && !found) setAttempt((n) => n + 1);
    });
    return () => {
      active = false;
      stop();
    };
  }, [id, attempt]);

  return url;
}
