import { describe, expect, it } from 'vitest';
import {
  isProfileFetchPending,
  isProfileReady,
  isValidEmail,
  isValidUpiId,
  normalizeIndianPhone,
  parseGstRateInput,
} from './profileValidation';
import type { Profile } from '../types/database';

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'u-1',
    full_name: 'Rajesh Tiwari',
    phone: '9876543210',
    business_name: 'Bhiti Travels',
    garage_location: null,
    upi_id: null,
    next_bill_no: 1,
    created_at: '2026-04-01T00:00:00Z',
    ...overrides,
  };
}

describe('profileValidation', () => {
  it('requires only business_name, full_name, and phone', () => {
    expect(isProfileReady(makeProfile())).toBe(true);
    expect(isProfileReady(makeProfile({ garage_location: null }))).toBe(true);
    expect(isProfileReady(makeProfile({ business_name: '  ' }))).toBe(false);
    expect(isProfileReady(makeProfile({ full_name: '' }))).toBe(false);
    expect(isProfileReady(makeProfile({ phone: null }))).toBe(false);
    expect(isProfileReady(null)).toBe(false);
  });

  it('normalizes 10-digit Indian phone numbers with optional +91 or 0 prefix', () => {
    expect(normalizeIndianPhone('+91 98765 43210')).toBe('9876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('9876543210');
    expect(normalizeIndianPhone('1234567890')).toBeNull();
  });

  it('validates optional email, UPI ID, and manually entered GST rate', () => {
    expect(isValidEmail('owner@example.com')).toBe(true);
    expect(isValidEmail('bad-email')).toBe(false);
    expect(isValidUpiId('rajesh@okaxis')).toBe(true);
    expect(isValidUpiId('bad upi')).toBe(false);

    expect(parseGstRateInput('')).toBeNull();
    expect(parseGstRateInput('5')).toBe(5);
    expect(parseGstRateInput('18.5')).toBe(18.5);
    expect(parseGstRateInput('-1')).toBeNull();
    expect(parseGstRateInput('101')).toBeNull();
  });

  it('keeps profileLoading true after auth resolves until that user profile finishes fetching', () => {
    expect(isProfileFetchPending(null, null, false)).toBe(false);
    // Right after session resolves, before fetch useEffect even runs:
    expect(isProfileFetchPending('user-1', null, false)).toBe(true);
    // While actively fetching:
    expect(isProfileFetchPending('user-1', null, true)).toBe(true);
    // Once fetched for user-1:
    expect(isProfileFetchPending('user-1', 'user-1', false)).toBe(false);
    // Switching accounts:
    expect(isProfileFetchPending('user-2', 'user-1', false)).toBe(true);
  });
});

