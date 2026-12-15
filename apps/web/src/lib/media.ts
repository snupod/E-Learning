import { useEffect, useState } from 'react';
import { api } from './api.js';

export function thumbnailSrcSet(url: string): string | undefined {
  try {
    const parsed = new URL(url, window.location.origin);
    const filename = parsed.pathname.split('/').pop();
    if (!filename || !/^[a-f0-9-]{36}_640\.webp$/.test(filename)) return undefined;
    // Public image route avoids modifying signed S3 URLs.
    return [320, 640, 960]
      .map(
        (width) =>
          `/api/media/raw/thumbnail/${filename.replace('_640.webp', `_${width}.webp`)} ${width}w`,
      )
      .join(', ');
  } catch {
    return undefined;
  }
}

/** Ubah S3 key (`video/x.mp4`, `avatar/y.png`) menjadi URL presigned; URL http langsung dipakai apa adanya. */
export function useMediaUrl(key: string | undefined | null): string {
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (!key) return;
    let alive = true;
    if (key.startsWith('http')) {
      queueMicrotask(() => {
        if (alive) setUrl(key);
      });
      return () => {
        alive = false;
      };
    }
    api
      .get('/media/playback', { params: { key } })
      .then((r) => {
        if (alive) setUrl(r.data.url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [key]);

  return url;
}
