import { supabase } from './supabase';

export const MEDIA_BUCKET = 'media';
export const MAX_MEDIA_BYTES = 300 * 1024;
export const TARGET_MEDIA_BYTES = 295 * 1024;

export type MediaFolder = 'logo' | 'signature' | 'vehicle';

export interface CompressedImageResult {
  blob: Blob;
  contentType: string;
  ext: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export function resolveTargetDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function buildMediaPath(
  userId: string,
  folder: MediaFolder,
  ext: string,
  now = Date.now(),
  nonce = Math.random().toString(36).slice(2, 8),
): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'webp';
  return `${safeUser}/${folder}-${now}-${nonce}.${safeExt}`;
}

export function formatKbLabel(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function loadHtmlImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

async function decodeImageSource(
  file: Blob,
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement for formats/orientations createImageBitmap misses
    }
  }
  const img = await loadHtmlImage(file);
  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => undefined,
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses an image file in the browser so its final size is strictly under 300 KB.
 */
export async function compressImageFile(
  file: File,
  options: {
    maxBytes?: number;
    maxDimension?: number;
    preferTransparency?: boolean;
  } = {},
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WEBP).');
  }

  const maxBytes = Math.min(MAX_MEDIA_BYTES - 1, options.maxBytes ?? TARGET_MEDIA_BYTES);
  const initialMaxDim = options.maxDimension ?? 1280;
  const preferTransparency = Boolean(
    options.preferTransparency ||
      file.type === 'image/png' ||
      file.type === 'image/webp',
  );

  const source = await decodeImageSource(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image compression.');
    }

    const mimeCandidates = preferTransparency
      ? (['image/png', 'image/webp', 'image/jpeg'] as const)
      : (['image/jpeg', 'image/webp'] as const);
    const qualities = [0.85, 0.72, 0.58, 0.45, 0.34];
    const dimensionFactors = [1, 0.78, 0.6, 0.45, 0.32];

    let smallestBlob: {
      blob: Blob;
      mime: string;
      width: number;
      height: number;
    } | null = null;

    for (const factor of dimensionFactors) {
      const targetMaxDim = Math.max(240, Math.round(initialMaxDim * factor));
      const dims = resolveTargetDimensions(source.width, source.height, targetMaxDim);
      canvas.width = dims.width;
      canvas.height = dims.height;

      for (const mime of mimeCandidates) {
        ctx.clearRect(0, 0, dims.width, dims.height);
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, dims.width, dims.height);
        }
        source.draw(ctx, dims.width, dims.height);

        for (const quality of qualities) {
          const blob = await canvasToBlob(canvas, mime, quality);
          if (!blob) continue;

          // Safari sometimes silently falls back to image/png for image/webp; check actual blob.type
          const actualMime = blob.type || mime;
          if (!smallestBlob || blob.size < smallestBlob.blob.size) {
            smallestBlob = {
              blob,
              mime: actualMime,
              width: dims.width,
              height: dims.height,
            };
          }

          if (blob.size <= maxBytes) {
            const ext = actualMime.includes('webp')
              ? 'webp'
              : actualMime.includes('png')
                ? 'png'
                : 'jpg';
            return {
              blob,
              contentType: actualMime,
              ext,
              sizeBytes: blob.size,
              width: dims.width,
              height: dims.height,
            };
          }
        }
      }
    }

    if (smallestBlob && smallestBlob.blob.size < MAX_MEDIA_BYTES) {
      const ext = smallestBlob.mime.includes('webp')
        ? 'webp'
        : smallestBlob.mime.includes('png')
          ? 'png'
          : 'jpg';
      return {
        blob: smallestBlob.blob,
        contentType: smallestBlob.mime,
        ext,
        sizeBytes: smallestBlob.blob.size,
        width: smallestBlob.width,
        height: smallestBlob.height,
      };
    }

    throw new Error('Could not compress image under 300 KB. Please choose a smaller image.');
  } finally {
    source.cleanup();
  }
}

export async function uploadCompressedMedia(params: {
  userId: string;
  folder: MediaFolder;
  compressed: CompressedImageResult;
}): Promise<{ path: string; signedUrl: string | null }> {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  const path = buildMediaPath(params.userId, params.folder, params.compressed.ext);
  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, params.compressed.blob, {
      contentType: params.compressed.contentType,
      upsert: false,
      cacheControl: '3600',
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: signedData } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(path, 3600);

  return {
    path,
    signedUrl: signedData?.signedUrl ?? null,
  };
}

export async function removeMediaPaths(paths: (string | null | undefined)[]): Promise<void> {
  if (!supabase) return;
  const cleanPaths = Array.from(
    new Set(paths.map((p) => p?.trim()).filter((p): p is string => Boolean(p))),
  );
  if (cleanPaths.length === 0) return;
  await supabase.storage.from(MEDIA_BUCKET).remove(cleanPaths);
}

export async function createSignedMediaUrls(
  paths: (string | null | undefined)[],
  expiresInSeconds = 3600,
): Promise<Record<string, string>> {
  if (!supabase) return {};
  const uniquePaths = Array.from(
    new Set(paths.map((p) => p?.trim()).filter((p): p is string => Boolean(p))),
  );
  if (uniquePaths.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) {
    return {};
  }

  const urls: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) {
      urls[item.path] = item.signedUrl;
    }
  }
  return urls;
}

