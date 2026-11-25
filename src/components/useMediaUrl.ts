import { useEffect, useState } from "react";
import { getMediaUrl } from "../lib/media";

/** Object URL for a stored image/video, or undefined while loading / if missing. */
export function useMediaUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    setUrl(undefined);
    if (id) getMediaUrl(id).then((u) => active && setUrl(u));
    return () => {
      active = false;
    };
  }, [id]);

  return url;
}
