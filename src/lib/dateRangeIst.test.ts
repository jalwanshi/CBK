import { describe, expect, it } from 'vitest';
import {
  extractWholeDayDates,
  formatTripDateSpan,
  resolveBookingCreatedAtIso,
  wholeDayRangeIso,
} from './dateRangeIst';

describe('dateRangeIst', () => {
  it('converts journey and return dates into full-day IST bounds', () => {
    expect(wholeDayRangeIso('2026-12-12', '2026-12-12')).toEqual({
      startIso: '2026-12-12T00:00:00+05:30',
      endIso: '2026-12-13T00:00:00+05:30',
    });

    expect(wholeDayRangeIso('2027-04-03', '2027-04-05')).toEqual({
      startIso: '2027-04-03T00:00:00+05:30',
      endIso: '2027-04-06T00:00:00+05:30',
    });
  });

  it('extracts journey and return dates back cleanly and formats spans', () => {
    const single = wholeDayRangeIso('2027-04-03', '2027-04-03');
    expect(extractWholeDayDates(single.startIso, single.endIso)).toEqual({
      journeyYmd: '2027-04-03',
      returnYmd: '2027-04-03',
    });
    expect(formatTripDateSpan(single.startIso, single.endIso)).toBe('03-04-2027');

    const multi = wholeDayRangeIso('2027-04-03', '2027-04-05');
    expect(extractWholeDayDates(multi.startIso, multi.endIso)).toEqual({
      journeyYmd: '2027-04-03',
      returnYmd: '2027-04-05',
    });
    expect(formatTripDateSpan(multi.startIso, multi.endIso)).toBe(
      '03-04-2027 – 05-04-2027',
    );
  });

  it('resolves booking date timestamps preserving IST calendar dates', () => {
    const existingIso = '2026-12-10T09:15:00.000Z';
    expect(
      resolveBookingCreatedAtIso('2026-12-10', existingIso, '2026-12-15'),
    ).toBe(existingIso);

    expect(
      resolveBookingCreatedAtIso(
        '2026-12-15',
        null,
        '2026-12-15',
        '2026-12-15T11:30:00.000Z',
      ),
    ).toBe('2026-12-15T11:30:00.000Z');

    expect(
      resolveBookingCreatedAtIso('2026-12-13', existingIso, '2026-12-15'),
    ).toBe('2026-12-13T12:00:00+05:30');
  });
});

