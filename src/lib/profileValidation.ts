import type { Profile } from '../types/database';

export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const trimmed =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(trimmed) ? trimmed : null;
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}

export function isValidUpiId(input: string): boolean {
  return /^[^\s@]+@[^\s@]+$/.test(input.trim());
}

export function parseGstRateInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return Math.round(num * 100) / 100;
}

export function isProfileReady(profile: Profile | null): boolean {
  if (!profile) return false;
  return Boolean(
    profile.business_name?.trim() &&
      profile.full_name?.trim() &&
      profile.phone?.trim(),
  );
}

/**
 * Prevents premature /profile redirects during the gap frame between
 * auth session resolution and the profile fetch effect completing.
 */
export function isProfileFetchPending(
  userId: string | null,
  loadedUserId: string | null,
  isFetching: boolean,
): boolean {
  if (!userId) return false;
  return isFetching || loadedUserId !== userId;
}

