export const BACKUP_TABLES = [
  'profiles',
  'vehicles',
  'customers',
  'routes',
  'bookings',
  'payments',
  'expenses',
] as const;

export const ALL_TABLES=[...BACKUP_TABLES,'booking_vehicles','bills','bill_sequences','receipt_sequences','invoice_adjustments','audit_logs'] as const;
export type BackupTableName = (typeof ALL_TABLES)[number];

export const TABLE_COLUMNS: Record<BackupTableName, string[]> = {
  bills:['id','booking_id','bill_number','total_amount','status'],booking_vehicles:['id','booking_id','vehicle_id'],
  bill_sequences:['owner_id','fy','last_seq'],receipt_sequences:['owner_id','fy','last_seq'],
  invoice_adjustments:['id','bill_id'],audit_logs:['id','entity_id','action','created_at'],
  profiles: [
    'id',
    'full_name',
    'phone',
    'alt_phone',
    'email',
    'address',
    'business_name',
    'garage_location',
    'upi_id',
    'bank_details',
    'bill_terms',
    'logo_path',
    'signature_path',
    'gst_enabled',
    'gstin',
    'gst_rate',
    'sac_code',
    'next_bill_no',
    'created_at',
  ],
  vehicles: [
    'id',
    'owner_id',
    'name',
    'reg_number',
    'fuel_type',
    'photo_path',
    'seats',
    'color',
    'per_km_rate',
    'base_price',
    'insurance_expiry',
    'puc_expiry',
    'permit_expiry',
    'active',
    'created_at',
  ],
  customers: ['id', 'owner_id', 'name', 'phone', 'address', 'gstin', 'created_at'],
  routes: [
    'id',
    'owner_id',
    'from_place',
    'to_place',
    'one_way_price',
    'round_trip_price',
    'created_at',
  ],
  bookings: [
    'id',
    'owner_id',
    'vehicle_id',
    'customer_id',
    'start_at',
    'end_at',
    'pickup',
    'drop_place',
    'trip_type',
    'status',
    'fare_type',
    'rate',
    'min_km',
    'base_price',
    'free_km',
    'fixed_price',
    'estimated_km',
    'start_odo',
    'end_odo',
    'driver_charge',
    'toll',
    'parking',
    'night_halt',
    'discount',
    'gst_enabled',
    'gst_rate',
    'gst_type',
    'started_at',
    'completed_at',
    'cancelled_at',
    'cancel_reason',
    'other_charge_name',
    'other_charge',
    'note',
    'bill_no',
    'created_at',
  ],
  payments: [
    'id',
    'owner_id',
    'booking_id',
    'amount',
    'mode',
    'paid_on',
    'adjusts_bill',
    'reference',
    'is_advance',
    'note',
  ],
  expenses: ['id', 'owner_id', 'vehicle_id', 'type', 'amount', 'spent_on', 'note'],
};

function sanitizeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = typeof value === 'object' ? JSON.stringify(value) : String(value);

  // Neutralize spreadsheet formula prefixes while keeping plain negative numbers intact
  if (/^[=+@\t\r]/.test(str) || (/^-/.test(str) && !/^-?\d+(\.\d+)?$/.test(str))) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(
  table: BackupTableName,
  rows: Record<string, unknown>[],
): string {
  const columns =
    rows.length > 0
      ? Array.from(
          new Set([...TABLE_COLUMNS[table], ...rows.flatMap(row=>Object.keys(row)).filter(k=>k!=='public_token')]),
        )
      : TABLE_COLUMNS[table];

  const headerLine = columns.map(sanitizeCsvValue).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => sanitizeCsvValue(row[col])).join(','),
  );

  // UTF-8 BOM ensures Excel opens Hindi/INR symbols cleanly
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}\r\n`;
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

