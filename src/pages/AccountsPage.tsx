import {useDecision} from '../components/useDecision';
import {PaymentBreakdown} from '../components/PaymentBreakdown'
import {enqueueOfflineMutation} from '../lib/offlineSync';import {makeIdempotencyKey} from '../lib/paymentService';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { ArrowLeftIcon, BookingsIcon, ChevronRightIcon, PlusIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { Page } from '../components/Page';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { isMissingSchemaError } from '../lib/bookingPersistence';
import {
  buildFinancialReport,
  resolveReportDateRange,
  type ReportPeriodType,
} from '../lib/financialReports';
import { formatDateDDMMYYYY, formatINR, toISTDateInput } from '../lib/format';
import { supabase } from '../lib/supabase';
import type {
  BookingWithRelations,
  Expense,
  ExpenseType,
  PaymentMode,
  Vehicle,
} from '../types/database';

const EXPENSE_TYPES: ExpenseType[] = [
  'diesel',
  'petrol',
  'cng',
  'ev_charging',
  'toll_tax',
  'driver_allowance',
  'service',
  'driver',
  'insurance',
  'other',
];

const EXPENSE_MODES: PaymentMode[] = ['cash', 'upi', 'bank', 'card', 'other'];

const BOOKINGS_ACCOUNTS_SELECT =
  '*, booking_vehicles(*), customer:customers(id, name), payments(*)';

interface ExpenseFormState {
  vehicle_id: string;
  booking_id: string;
  type: ExpenseType;
  amount: string;
  spent_on: string;
  payment_method: PaymentMode;
  recoverable_from_customer: boolean;
  note: string;
}

function shiftMonthYm(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function AccountsPage() {
  const {ask,decision}=useDecision();
  const { user } = useAuth();
  const { t,lang } = usePreferences();

  const todayYmd = useMemo(() => toISTDateInput(), []);
  const [period, setPeriod] = useState<ReportPeriodType>('monthly');
  const [monthYm, setMonthYm] = useState(() => todayYmd.slice(0, 7));
  const [customFromYmd, setCustomFromYmd] = useState(() => `${todayYmd.slice(0, 7)}-01`);
  const [customToYmd, setCustomToYmd] = useState(() => todayYmd);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<BookingWithRelations[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ExpenseType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseFormState>({
    vehicle_id: '',
    booking_id: '',
    type: 'diesel',
    amount: '',
    spent_on: todayYmd,
    payment_method: 'cash',
    recoverable_from_customer: false,
    note: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [vRes, bRes, eRes] = await Promise.all([
        supabase.from('vehicles').select('*').order('name', { ascending: true }),
        supabase.from('bookings').select(BOOKINGS_ACCOUNTS_SELECT),
        supabase
          .from('expenses')
          .select('*, vehicle:vehicles(id, name, reg_number, color)')
          .order('spent_on', { ascending: false }),
      ]);

      const firstErr = vRes.error || bRes.error || eRes.error;
      if (firstErr) {
        setError(firstErr.message);
      } else {
        setVehicles((vRes.data ?? []) as Vehicle[]);
        setBookings((bRes.data ?? []) as unknown as BookingWithRelations[]);
        const rawExp = (eRes.data ?? []) as unknown as Array<
          Omit<Expense, 'vehicle'> & {
            vehicle:
              | Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'>
              | Array<Pick<Vehicle, 'id' | 'name' | 'reg_number' | 'color'>>
              | null;
          }
        >;
        setExpenses(
          rawExp.map((row) => ({
            ...row,
            vehicle: Array.isArray(row.vehicle)
              ? row.vehicle[0] ?? null
              : row.vehicle,
          })),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.active),
    [vehicles],
  );

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles],
  );

  const range = useMemo(
    () =>
      resolveReportDateRange({
        period,
        todayYmd,
        anchorMonthYm: monthYm,
        customFromYmd,
        customToYmd,
      }),
    [period, todayYmd, monthYm, customFromYmd, customToYmd],
  );

  const report = useMemo(
    () =>
      buildFinancialReport({
        vehicles,
        bookings,
        expenses,
        fromYmd: range.fromYmd,
        toYmd: range.toYmd,
      }),
    [vehicles, bookings, expenses, range.fromYmd, range.toYmd],
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((e) => {
        const spent = (e.spent_on ?? '').slice(0, 10);
        if (spent < range.fromYmd || spent > range.toYmd) return false;
        if (vehicleFilter !== 'all' && e.vehicle_id !== vehicleFilter) return false;
        if (typeFilter !== 'all' && e.type !== typeFilter) return false;
        return true;
      }),
    [expenses, range.fromYmd, range.toYmd, vehicleFilter, typeFilter],
  );

  function exportReportCsv() {
    const headers = [
      'Vehicle',
      'Reg Number',
      'Trips',
      'Booked Fare',
      'Earned Revenue (Excl GST)',
      'Booking Fee Revenue',
      'Cash Received',
      'Outstanding',
      'Expenses',
      'Net Profit',
    ];
    const lines = [
      headers.join(','),
      ...report.rows.map((r) =>
        [
          `"${r.vehicle.name.replace(/"/g, '""')}"`,
          `"${r.vehicle.reg_number}"`,
          r.tripCount,
          r.bookedFare,
          r.earnedRevenue,
          r.bookingFeeRevenue,
          r.cashReceived,
          r.outstanding,
          r.expense,
          r.profit,
        ].join(','),
      ),
      [
        '"TOTAL"',
        '""',
        '',
        report.totalBookedFare,
        report.earnedRevenue,
        report.bookingFeeRevenue,
        report.cashReceived,
        report.outstandingReceivables,
        report.journeyExpenses,
        report.netProfit,
      ].join(','),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safarbook-report-${range.fromYmd}-to-${range.toYmd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openNewModal() {
    setEditing(null);
    const defaultDate = monthYm === todayYmd.slice(0, 7) ? todayYmd : range.fromYmd;
    setForm({
      vehicle_id: activeVehicles[0]?.id ?? vehicles[0]?.id ?? '',
      booking_id: '',
      type: 'diesel',
      amount: '',
      spent_on: defaultDate,
      payment_method: 'cash',
      recoverable_from_customer: false,
      note: '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(expense: Expense) {
    setEditing(expense);
    setForm({
      vehicle_id: expense.vehicle_id,
      booking_id: expense.booking_id ?? '',
      type: expense.type,
      amount: String(expense.amount),
      spent_on: expense.spent_on,
      payment_method: expense.payment_method ?? 'cash',
      recoverable_from_customer: Boolean(expense.recoverable_from_customer),
      note: expense.note ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    setFormError(null);

    if (!form.vehicle_id) {
      setFormError(t.accounts.validation.vehicleRequired);
      return;
    }
    const amt = Math.round(Number(form.amount) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError(t.accounts.validation.amountInvalid);
      return;
    }
    if (!form.spent_on) {
      setFormError(t.accounts.validation.dateRequired);
      return;
    }

    const v3Payload = {
      vehicle_id: form.vehicle_id,
      booking_id: form.booking_id || null,
      type: form.type,
      amount: amt,
      spent_on: form.spent_on,
      payment_method: form.payment_method,
      recoverable_from_customer: form.recoverable_from_customer,
      note: form.note.trim() || null,
    };

    const v2FallbackType: ExpenseType = ['diesel', 'service', 'driver', 'insurance', 'other'].includes(
      form.type,
    )
      ? form.type
      : 'other';

    const v2Payload = {
      vehicle_id: form.vehicle_id,
      type: v2FallbackType,
      amount: amt,
      spent_on: form.spent_on,
      note: form.note.trim() || null,
    };

    setSaving(true);
    try {
      if(!navigator.onLine&&!editing){
       const key=makeIdempotencyKey('exp')
       await enqueueOfflineMutation({kind:'record_expense',summary:form.type+' · '+formatINR(amt),id:key,idempotencyKey:key,payload:{...v3Payload,owner_id:user.id,idempotencyKey:key}})
       setModalOpen(false);void ask(t.bookingV3.sync.offlineNotice);return
      }
      if (editing) {
        let { data, error: updErr } = await supabase
          .from('expenses')
          .update(v3Payload)
          .eq('id', editing.id)
          .select('*')
          .single<Expense>();

        if (updErr && isMissingSchemaError(updErr)) {
          const retry = await supabase
            .from('expenses')
            .update(v2Payload)
            .eq('id', editing.id)
            .select('*')
            .single<Expense>();
          data = retry.data;
          updErr = retry.error;
        }

        if (updErr || !data) {
          setFormError(updErr?.message ?? 'Update failed');
          return;
        }
        const v = vehicleMap.get(data.vehicle_id) ?? null;
        setExpenses((prev) =>
          prev
            .map((item) => (item.id === data!.id ? { ...data!, vehicle: v } : item))
            .sort((a, b) => b.spent_on.localeCompare(a.spent_on)),
        );
      } else {
        let { data, error: insErr } = await supabase
          .from('expenses')
          .insert({ ...v3Payload, owner_id: user.id })
          .select('*')
          .single<Expense>();

        if (insErr && isMissingSchemaError(insErr)) {
          const retry = await supabase
            .from('expenses')
            .insert({ ...v2Payload, owner_id: user.id })
            .select('*')
            .single<Expense>();
          data = retry.data;
          insErr = retry.error;
        }

        if (insErr || !data) {
          setFormError(insErr?.message ?? 'Save failed');
          return;
        }
        const v = vehicleMap.get(data.vehicle_id) ?? null;
        setExpenses((prev) =>
          [{ ...data!, vehicle: v }, ...prev].sort((a, b) =>
            b.spent_on.localeCompare(a.spent_on),
          ),
        );
      }
      setModalOpen(false);
    } catch(e){setFormError((e as Error).message)} finally {
      setSaving(false);
    }
  }

  async function handleDelete(expense: Expense) {
    if (!supabase || !await ask(t.accounts.deleteConfirm+'\n'+formatINR(Number(expense.amount)),t.common.delete,true)) return;
    setDeletingId(expense.id);
    setError(null);
    try {
      const { error: delErr } = await supabase
        .from('expenses')
        .delete()
        .eq('id', expense.id);

      if (delErr) {
        setError(delErr.message);
      } else {
        setExpenses((prev) => prev.filter((e) => e.id !== expense.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingId(null);
    }
  }

  const inputClass =
    'min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20';

  const topAddAction = (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={exportReportCsv}
        aria-label="Export CSV"
        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)] print:hidden"
      >
        <Icon name="download" size={16} />
        <span className="hidden sm:inline">{t.bookingV3.reports.exportCsv}</span>
      </button>
      <button
        type="button"
        disabled={vehicles.length === 0}
        onClick={openNewModal}
        className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-[var(--on-primary)] transition-transform active:scale-[0.98] hover:bg-[var(--primary-hover)] disabled:opacity-50 print:hidden"
      >
        <PlusIcon className="h-4 w-4" />
        <span>{t.accounts.addExpenseButton}</span>
      </button>
    </div>
  );

  const periodTabs: Array<{ key: ReportPeriodType; label: string }> = [
    { key: 'daily', label: t.bookingV3.reports.daily },
    { key: 'weekly', label: t.bookingV3.reports.weekly },
    { key: 'monthly', label: t.bookingV3.reports.monthly },
    { key: 'yearly', label: t.bookingV3.reports.yearly },
    { key: 'custom', label: t.bookingV3.reports.custom },
  ];

  return (
    <Page
      title={t.accounts.title}
      subtitle={`${formatDateDDMMYYYY(range.fromYmd)} — ${formatDateDDMMYYYY(range.toYmd)}`}
      backTo="/more"
      actions={topAddAction}
    >
      {/* Period Type Switcher */}
      <div className="space-y-3 print:hidden">
        <div className="report-periods flex gap-2 overflow-x-auto pb-1">
          {periodTabs.map((pt) => (
            <button
              key={pt.key}
              type="button"
              aria-pressed={period === pt.key}
              onClick={() => setPeriod(pt.key)}
              className={`min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-bold transition ${
                period === pt.key
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>

        {period === 'monthly' || period === 'yearly' ? (
          <div
            className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-2"
            style={{ boxShadow: 'var(--shadow-sm)' }}
          >
            <button
              type="button"
              aria-label={t.accounts.prevMonth}
              onClick={() =>
                setMonthYm((m) => shiftMonthYm(m, period === 'yearly' ? -12 : -1))
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="acc-month" className="sr-only sm:not-sr-only text-xs font-semibold text-[var(--text-muted)]">
                {t.accounts.monthLabel}:
              </label>
              <input
                id="acc-month" style={{width:"100%",minWidth:0,textAlign:"center"}}
                type="month"
                value={monthYm}
                onChange={(e) => {
                  if (e.target.value) setMonthYm(e.target.value);
                }}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base font-semibold text-[var(--text)]"
              />
            </div>

            <button
              type="button"
              aria-label={t.accounts.nextMonth}
              onClick={() =>
                setMonthYm((m) => shiftMonthYm(m, period === 'yearly' ? 12 : 1))
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        ) : period === 'custom' ? (
          <div className="grid gap-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-xs text-[var(--text-muted)]">
                {t.bookings.dateRangeFromLabel}
              </label>
              <input
                type="date"
                value={customFromYmd}
                onChange={(e) => setCustomFromYmd(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[var(--text-muted)]">
                {t.bookings.dateRangeToLabel}
              </label>
              <input
                type="date"
                value={customToYmd}
                onChange={(e) => setCustomToYmd(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        ) : null}
      </div>

      {loading ? (
        <LoadingState variant="accounts" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <div className="space-y-6">
          {/* Separated Financial Totals */}
          <section className="journey-kpis grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.earnedRevenue}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--text)]">
                {formatINR(report.earnedRevenue)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.bookingFeeRevenue}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--text)]">
                {formatINR(report.bookingFeeRevenue)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.cashReceived}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--success)]">
                {formatINR(report.cashReceived)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.adjustableAdvances}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--info)]">
                {formatINR(report.adjustableAdvances)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.receivables}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--warning)]">
                {formatINR(report.outstandingReceivables)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.accounts.bookedFareLabel}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--text)]">
                {formatINR(report.totalBookedFare)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookings.gstAmountLabel}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--text-muted)]">
                {formatINR(report.gstCollected)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.bookingV3.reports.refunds}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--danger)]">
                {formatINR(report.refunds)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]">
              <p className="text-xs text-[var(--text-muted)]">
                {t.accounts.totalExpenseLabel}
              </p>
              <p className="mt-1 text-lg font-bold text-[var(--warning)]">
                {formatINR(report.journeyExpenses)}
              </p>
            </div>
            <div className="rounded-[var(--card-radius)] border border-[var(--accent)]/50 bg-[var(--panel)] p-[var(--card-padding)] text-[var(--panel-fg)] shadow-[var(--shadow-sm)]">
              <p className="text-xs text-[var(--accent)]">{t.accounts.netProfitLabel}</p>
              <p
                className={`mt-1 text-lg font-extrabold ${
                  report.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatINR(report.netProfit)}
              </p>
            </div>
          </section>
          <PaymentBreakdown bookings={bookings} expenses={expenses} range={range}/>

          {/* Per-Vehicle Financial Breakdown */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-[var(--text)]">
              {t.accounts.perVehicleTitle}
            </h2>
            {bookings.some(b=>(b.booking_vehicles?.length??0)>1)&&<p className="text-xs text-[var(--text-muted)]">{lang==='hi'?'एक बुकिंग की आमदनी गाड़ियों में बराबर बाँटी जाती है। खर्च चुनी गई गाड़ी पर दर्ज होता है।':lang==='hinglish'?'Multi-car income barabar split hoti hai. Expense selected car ka hai.':'Multi-car revenue is split equally. Expenses stay with the selected vehicle.'}</p>}
            {report.rows.length === 0 ? (
              <EmptyState
                icon={<BookingsIcon className="h-7 w-7" />}
                title={t.accounts.noVehiclesYet}
                description={t.vehicles.emptyDescription}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {report.rows.map((row) => (
                  <article
                    key={row.vehicle.id}
                    className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
                    style={{ boxShadow: 'var(--shadow-sm)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: row.vehicle.color }}
                        />
                        <h3 className="break-words text-base leading-snug font-bold text-[var(--text)]">
                          {row.vehicle.name}{' '}
                          <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                            ({row.vehicle.reg_number})
                          </span>
                        </h3>
                      </div>
                      <span className="rounded-full bg-[var(--surface-sunken)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                        {row.tripCount} {t.nav.bookings}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-sunken)] p-3 text-sm tabular-nums sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.bookingV3.reports.earnedRevenue}
                        </p>
                        <p className="font-semibold text-[var(--text)]">
                          {formatINR(row.earnedRevenue)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.bookingV3.reports.cashReceived}
                        </p>
                        <p className="font-semibold text-[var(--success)]">
                          {formatINR(row.cashReceived)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.bookingV3.reports.receivables}
                        </p>
                        <p className="font-semibold text-[var(--warning)]">
                          {formatINR(row.outstanding)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.accounts.bookedFareLabel}
                        </p>
                        <p className="font-semibold text-[var(--text)]">
                          {formatINR(row.bookedFare)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.accounts.totalExpenseLabel}
                        </p>
                        <p className="font-semibold text-[var(--warning)]">
                          {formatINR(row.expense)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t.accounts.netProfitLabel}
                        </p>
                        <p
                          className={`font-bold ${
                            row.profit >= 0
                              ? 'text-[var(--success)]'
                              : 'text-[var(--danger)]'
                          }`}
                        >
                          {formatINR(row.profit)}
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Expenses List */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--text)]">
                {t.accounts.expensesListTitle} ({filteredExpenses.length})
              </h2>

              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                <select
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value)}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] sm:flex-none"
                >
                  <option value="all">{t.accounts.allVehiclesFilter}</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | ExpenseType)
                  }
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] sm:flex-none"
                >
                  <option value="all">{t.accounts.allTypesFilter}</option>
                  {EXPENSE_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {t.accounts.types[tp]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredExpenses.length === 0 ? (
              <p className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                {t.accounts.noExpensesMonth}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredExpenses.map((exp) => {
                  const v = exp.vehicle ?? vehicleMap.get(exp.vehicle_id) ?? null;
                  return (
                    <article
                      key={exp.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: v?.color ?? 'var(--primary)' }}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[var(--text)] tabular-nums">
                              {formatINR(Number(exp.amount))}
                            </span>
                            <span className="rounded-full bg-[var(--surface-sunken)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
                              {t.accounts.types[exp.type]}
                            </span>
                            {exp.recoverable_from_customer ? (
                              <span className="rounded-full bg-[var(--info-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--info)]">
                                {t.bookingV3.fields.recoverableFromCustomer}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {v?.name ?? '—'} · {formatDateDDMMYYYY(exp.spent_on)}
                            {exp.payment_method
                              ? ` · ${t.bookings.paymentModes[exp.payment_method]}`
                              : ''}
                          </p>
                          {exp.note ? (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {exp.note}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 gap-2 print:hidden">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-xs font-semibold text-[var(--text)]"
                        >
                          {t.common.edit}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === exp.id}
                          onClick={() => void handleDelete(exp)}
                          className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 text-xs font-semibold text-[var(--danger)] disabled:opacity-60"
                        >
                          {t.common.delete}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Expense Modal */}
      <Modal
        open={modalOpen}
        title={editing ? t.accounts.editExpenseTitle : t.accounts.newExpenseTitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="e-vehicle" className="block text-sm font-medium text-[var(--text)]">
                {t.accounts.vehicleLabel} *
              </label>
              <select
                id="e-vehicle"
                value={form.vehicle_id}
                onChange={(e) => setForm((f) => ({ ...f, vehicle_id: e.target.value }))}
                className={inputClass}
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.reg_number})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="e-booking" className="block text-sm font-medium text-[var(--text)]">
                {t.bookingV3.fields.bookingId}
              </label>
              <select
                id="e-booking"
                value={form.booking_id}
                onChange={(e) => setForm((f) => ({ ...f, booking_id: e.target.value }))}
                className={inputClass}
              >
                <option value="">{t.bookingV3.reports.generalFleetExpense}</option>
                {bookings
                  .filter((b) => b.vehicle_id === form.vehicle_id && b.status !== 'cancelled')
                  .slice(0, 30)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_number ? `${b.booking_number} · ` : ''}
                      {b.customer?.name ?? b.pickup} ({formatDateDDMMYYYY(b.start_at)})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="e-type" className="block text-sm font-medium text-[var(--text)]">
                {t.accounts.typeLabel} *
              </label>
              <select
                id="e-type"
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value as ExpenseType }))
                }
                className={inputClass}
              >
                {EXPENSE_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {t.accounts.types[tp]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="e-amount" className="block text-sm font-medium text-[var(--text)]">
                {t.accounts.amountLabel} *
              </label>
              <input
                id="e-amount"
                type="number"
                min={1}
                step="10"
                required
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                placeholder="1200"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="e-date" className="block text-sm font-medium text-[var(--text)]">
                {t.accounts.spentOnLabel} *
              </label>
              <input
                id="e-date"
                type="date"
                required
                value={form.spent_on}
                onChange={(e) => setForm((f) => ({ ...f, spent_on: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="e-mode" className="block text-sm font-medium text-[var(--text)]">
                {t.bookings.paymentModeLabel}
              </label>
              <select
                id="e-mode"
                value={form.payment_method}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    payment_method: e.target.value as PaymentMode,
                  }))
                }
                className={inputClass}
              >
                {EXPENSE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {t.bookings.paymentModes[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={form.recoverable_from_customer}
              onChange={(e) =>
                setForm((f) => ({ ...f, recoverable_from_customer: e.target.checked }))
              }
              className="h-5 w-5 accent-[var(--accent)]"
            />
            <span>{t.bookingV3.fields.recoverableFromCustomer}</span>
          </label>

          <div className="space-y-1">
            <label htmlFor="e-note" className="block text-sm font-medium text-[var(--text)]">
              {t.accounts.noteLabel}
            </label>
            <input
              id="e-note"
              type="text"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              placeholder={t.accounts.notePlaceholder}
              className={inputClass}
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--on-primary)] disabled:opacity-60"
            >
              {saving ? t.common.saving : t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    {decision}
    </Page>
  );
}
