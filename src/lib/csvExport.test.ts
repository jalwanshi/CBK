import { describe, expect, it } from 'vitest';
import { BACKUP_TABLES, rowsToCsv } from './csvExport';

describe('csvExport', () => {
  it('includes all 7 schema tables', () => {
    expect(BACKUP_TABLES).toEqual([
      'profiles',
      'vehicles',
      'customers',
      'routes',
      'bookings',
      'payments',
      'expenses',
    ]);
  });

  it('escapes commas, quotes, newlines and includes UTF-8 BOM', () => {
    const csv = rowsToCsv('customers', [
      {
        id: 'c-1',
        owner_id: 'o-1',
        name: 'Ramesh "Bhai"',
        phone: '9876543210',
        address: 'Bhiti, Ambedkar Nagar\nUP',
        created_at: '2026-04-01T00:00:00Z',
      },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Ramesh ""Bhai"""');
    expect(csv).toContain('"Bhiti, Ambedkar Nagar\nUP"');
  });

  it('outputs header-only CSV when table has 0 rows', () => {
    const csv = rowsToCsv('expenses', []);
    expect(csv).toBe('\uFEFFid,owner_id,vehicle_id,type,amount,spent_on,note\r\n');
  });
});

