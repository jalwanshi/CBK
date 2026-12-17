import { useEffect, useMemo, useState } from 'react';
import { createSignedMediaUrls } from './media';

/**
 * Resolves signed URLs from the private `media` Supabase Storage bucket.
 */
export function useSignedMediaUrls(
  paths: (string | null | undefined)[],
): {
  signedUrls: Record<string, string>;
  loading: boolean;
} {
  const normalizedKey = useMemo(
    () =>
      Array.from(
        new Set(paths.map((p) => p?.trim()).filter((p): p is string => Boolean(p))),
      )
        .sort()
        .join('|'),
    [paths],
  );

  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const pathList = normalizedKey ? normalizedKey.split('|') : [];
    if (pathList.length === 0) {
      setSignedUrls({});
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    createSignedMediaUrls(pathList)
      .then((urls) => {
        if (!active) return;
        setSignedUrls(urls);
      })
      .catch(() => {
        if (!active) return;
        setSignedUrls({});
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [normalizedKey]);

  return { signedUrls, loading };
}

