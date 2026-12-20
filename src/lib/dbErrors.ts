export interface DbErrorLike {
  code?: string;
  message?: string;
}

export function getDbErrorKind(
  err: unknown,
): 'duplicate' | 'doubleBooking' | 'permission' | 'unknown' {
  if (!err || typeof err !== 'object') return 'unknown';
  const { code, message } = err as DbErrorLike;
  if (code === '23P01' || message?.includes('no_double_booking') || message?.includes('exclusion constraint')) {
    return 'doubleBooking';
  }
  if (code === '23505' || message?.includes('duplicate key')) return 'duplicate';
  if (code === '42501') return 'permission';
  return 'unknown';
}

