import { useCallback, useState } from 'react';

/**
 * A video's link, kept while the video is on screen. The API signs a new link for the same
 * file every few minutes; putting the new one on a playing <video> would restart it and
 * download it again. The link in use is only swapped for the newest one when it stops
 * working (it has expired), so playback carries on from the browser's cache otherwise.
 */
export function useStableVideoSrc(latest: string | undefined): {
  src: string | undefined;
  /** Call on the video's error: true when a newer link was taken (not a real failure). */
  retryWithLatest: () => boolean;
} {
  const [src, setSrc] = useState(latest);
  const retryWithLatest = useCallback(() => {
    if (!latest || latest === src) return false;
    setSrc(latest);
    return true;
  }, [latest, src]);
  return { src: src ?? latest, retryWithLatest };
}
