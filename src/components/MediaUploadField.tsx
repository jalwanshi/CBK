import { useEffect, useId, useRef, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import {
  compressImageFile,
  formatKbLabel,
  type CompressedImageResult,
} from '../lib/media';

interface MediaUploadFieldProps {
  label: string;
  hint?: string;
  savedSignedUrl?: string | null;
  hasSavedPath?: boolean;
  pendingFile: CompressedImageResult | null;
  clearedSaved: boolean;
  maxDimension?: number;
  preferTransparency?: boolean;
  previewAspect?: 'contain' | 'cover';
  onSelectPending: (result: CompressedImageResult) => void;
  onRemove: () => void;
}

export function MediaUploadField({
  label,
  hint,
  savedSignedUrl,
  hasSavedPath = false,
  pendingFile,
  clearedSaved,
  maxDimension = 800,
  preferTransparency = false,
  previewAspect = 'contain',
  onSelectPending,
  onRemove,
}: MediaUploadFieldProps) {
  const { t } = usePreferences();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);

  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile.blob);
    setPendingPreviewUrl(url);
    setImgLoadFailed(false);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pendingFile]);

  useEffect(() => {
    setImgLoadFailed(false);
  }, [savedSignedUrl]);

  const activePreviewUrl = pendingPreviewUrl ?? (!clearedSaved ? savedSignedUrl ?? null : null);
  const hasImage = Boolean(pendingFile || (!clearedSaved && hasSavedPath));

  async function handleFileChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension,
        preferTransparency,
      });
      onSelectPending(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-[#24416B] dark:bg-[#071529]/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-[#0B1F3A] dark:text-slate-100"
        >
          {label}
        </label>
        {pendingFile ? (
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
            {t.media.compressedBadge} · {formatKbLabel(pendingFile.sizeBytes)}
          </span>
        ) : !clearedSaved && hasSavedPath ? (
          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-[#10294B] dark:text-slate-300">
            {t.media.savedBadge}
          </span>
        ) : null}
      </div>

      {hint ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {preferTransparency && activePreviewUrl && !imgLoadFailed ? (
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <div className="flex h-20 w-24 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
              <img
                src={activePreviewUrl}
                alt={`${label} light`}
                loading="lazy"
                onError={() => setImgLoadFailed(true)}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="flex h-20 w-24 items-center justify-center overflow-hidden rounded-xl border border-[#1D375E] bg-[#0B1F3A] p-1.5">
              <img
                src={activePreviewUrl}
                alt={`${label} dark`}
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        ) : (
          <div
            className={`flex h-24 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--border)] sm:w-36 ${preferTransparency ? 'bg-white' : 'bg-[var(--surface-sunken)]'
              }`}
          >
            {activePreviewUrl && !imgLoadFailed ? (
              <img
                src={activePreviewUrl}
                alt={label}
                loading="lazy"
                onError={() => setImgLoadFailed(true)}
                className={`h-full w-full ${previewAspect === 'cover' ? 'object-cover' : 'object-contain p-1.5'
                  }`}
              />
            ) : (
              <span className="px-2 text-center text-xs text-[var(--text-muted)]">
                {t.media.noImage}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-1 flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e.target.files)}
            className="sr-only"
          />
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-[#0B1F3A] transition hover:bg-slate-100 dark:border-[#24416B] dark:bg-[#10294B] dark:text-slate-100 dark:hover:bg-[#173660]"
          >
            {compressing
              ? t.media.compressing
              : hasImage
                ? t.media.changePhoto
                : t.media.uploadPhoto}
          </label>

          {hasImage && !compressing ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                onRemove();
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {t.media.removePhoto}
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

