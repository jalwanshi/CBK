import { describe, expect, it } from 'vitest';
import {
  formatDateDDMMYYYY,
  formatINR,
  fromISTDateTimeInput,
  normalizePhoneInput,
  toISTDateTimeInput,
  toTelHref,
} from './format';

describe('format utilities', () => {
  it('formats INR with Indian grouping', () => {
    expect(formatINR(4000)).toBe('₹4,000');
    expect(formatINR(125000)).toBe('₹1,25,000');
    expect(formatINR(1250.5)).toBe('₹1,250.50');
  });

  it('formats YYYY-MM-DD dates as DD-MM-YYYY without timezone drift', () => {
    expect(formatDateDDMMYYYY('2026-04-03')).toBe('03-04-2026');
    expect(formatDateDDMMYYYY(null)).toBe('—');
  });

  it('formats ISO timestamps in Asia/Kolkata as DD-MM-YYYY', () => {
    // 2026-04-02T20:00:00Z is 2026-04-03 01:30 IST
    expect(formatDateDDMMYYYY('2026-04-02T20:00:00Z')).toBe('03-04-2026');
  });

  it('converts datetime-local values using Asia/Kolkata (+05:30)', () => {
    expect(fromISTDateTimeInput('2026-04-03T09:30')).toBe(
      '2026-04-03T09:30:00+05:30',
    );
    expect(toISTDateTimeInput('2026-04-03T04:00:00Z')).toBe('2026-04-03T09:30');
    expect(fromISTDateTimeInput('invalid')).toBeNull();
  });

  it('builds tel links and normalizes phone inputs', () => {
    expect(normalizePhoneInput('+91 98765 43210')).toBe('9876543210');
    expect(toTelHref('9876543210')).toBe('tel:+919876543210');
    expect(toTelHref('')).toBeNull();
  });
});

