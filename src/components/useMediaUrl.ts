import { useEffect, useState } from "react";
import { getMediaUrl } from "../lib/media";

/** How many pictures or videos are being read from the media store right now. */
let loading = 0;

/**
 * True while any slide on screen is still waiting for a picture from the media store. A slide draws
 * nothing in a picture's place until it arrives, so the PDF/PowerPoint export checks this before it
 * takes a slide's snapshot (otherwise it can photograph the slide without its picture).
 */
export const mediaLoading = (): boolean => loading > 0;

/** Object URL for a stored image/video, or undefined while loading / if missing. */
export function useMediaUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    setUrl(undefined);
    if (id) {
      loading++;
      getMediaUrl(id)
        .then((u) => active && setUrl(u))
        .finally(() => {
          // Let React draw the picture before it counts as loaded.
          requestAnimationFrame(() => loading--);
        });
    }
    return () => {
      active = false;
    };
  }, [id]);

  return url;
}
