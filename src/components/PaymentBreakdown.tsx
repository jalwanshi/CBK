import { useMemo } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import type { BookingWithRelations, Expense, PaymentMode } from '../types/database';
import { toPaise, fromPaise } from '../lib/fare';
import { formatINR } from '../lib/format';

export function PaymentBreakdown({
  bookings,
  expenses,
  range,
}: {
  bookings: BookingWithRelations[];
  expenses: Expense[];
  range: { fromYmd: string; toYmd: string };
}) {
  const { t, lang } = usePreferences();
  const rows = useMemo(() => {
    const active = (date: string) => date >= range.fromYmd && date <= range.toYmd;
    const map = new Map<PaymentMode, { received: number; refunded: number; spent: number }>();
    function line(mode: PaymentMode) {
      const row = map.get(mode) ?? { received: 0, refunded: 0, spent: 0 };
      map.set(mode, row);
      return row;
    }
    for (const b of bookings) {
      if (b.booking_status === 'draft' || b.status === 'enquiry') continue;
      for (const p of b.payments ?? []) {
        if (
          !active(p.paid_on) ||
          p.category === 'reversal' ||
          (p.transaction_status && p.transaction_status !== 'completed')
        )
          continue;
        const row = line(p.mode),
          n = toPaise(Number(p.amount));
        if (n < 0) row.refunded -= n;
        else row.received += n;
      }
    }
    for (const expense of expenses)
      if (active(expense.spent_on))
        line(expense.payment_method ?? 'cash').spent += toPaise(Number(expense.amount));
    return Array.from(map.entries());
  }, [bookings, expenses, range]);
  if (!rows.length) return null;
  const labels =
    lang === 'hi'
      ? ['भुगतान का हिसाब', 'जमा', 'रिफंड', 'खर्च', 'कुल बदलाव']
      : lang === 'hinglish'
        ? ['Payment ka hisaab', 'Jama', 'Refund', 'Kharch', 'Net change']
        : ['Payment breakdown', 'Received', 'Refunds', 'Spent', 'Net change'];
  return (
    <section className="sb-section">
      <h2>{labels[0]}</h2>
      {rows.map(([mode, r]) => (
        <div className="border-t border-[var(--border)] pt-3" key={mode}>
          <div className="flex flex-wrap justify-between gap-1 text-sm font-bold">
            <span>{t.bookings.paymentModes[mode]}</span>
            <span>
              {labels[4]} · {formatINR(fromPaise(r.received - r.refunded - r.spent))}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs tabular-nums">
            {[r.received, r.refunded, r.spent].map((n, i) => (
              <div key={i}>
                <span className="text-[var(--text-muted)]">{labels[i + 1]}</span>
                <p className="mt-1 font-medium">{formatINR(fromPaise(n))}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
