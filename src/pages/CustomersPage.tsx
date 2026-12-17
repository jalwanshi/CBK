import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import { PhoneIcon, PlusIcon, SearchIcon, UsersIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { Page } from '../components/Page';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { EmptyState, ErrorState, LoadingState } from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { buildWhatsAppUrl } from '../lib/billLinks';
import { isMissingSchemaError } from '../lib/bookingPersistence';
import {
  bookingFinance,
  customerPendingBalance,
  resolveIndependentBookingStatus,
  resolveIndependentJourneyStatus,
} from '../lib/customerBalance';
import { fromPaise, toPaise } from '../lib/fare';
import {
  formatDateDDMMYYYY,
  formatINR,
  normalizePhoneInput,
  toTelHref,
} from '../lib/format';
import { supabase } from '../lib/supabase';
import type {
  BookingWithRelations,
  Customer,
  PaymentSummary,
} from '../types/database';

interface CustomerFormState {
  name: string;
  phone: string;
  alternate_phone: string;
  address: string;
  gstin: string;
  notes: string;
}

const EMPTY_FORM: CustomerFormState = {
  name: '',
  phone: '',
  alternate_phone: '',
  address: '',
  gstin: '',
  notes: '',
};

const BOOKING_SELECT =
  '*, vehicle:vehicles(id, name, reg_number, color, fuel_type), customer:customers(id, name, phone, alternate_phone, address, gstin), payments(*)';

export function CustomersPage() {
  const { user, profile } = useAuth();
  const { t } = usePreferences();
  const { showToast } = useToast();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bookings, setBookings] = useState<BookingWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [ledgerTab, setLedgerTab] = useState<'bookings' | 'payments'>('bookings');

  // Booking-specific settlement modal inside ledger
  const [payBooking, setPayBooking] = useState<BookingWithRelations | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{
    booking: BookingWithRelations;
    payment: PaymentSummary;
    remaining: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [custRes, bookRes] = await Promise.all([
        supabase.from('customers').select('*').order('name', { ascending: true }),
        supabase
          .from('bookings')
          .select(BOOKING_SELECT)
          .order('start_at', { ascending: false }),
      ]);

      if (custRes.error) {
        setError(custRes.error.message);
      } else if (bookRes.error) {
        setError(bookRes.error.message);
      } else {
        setCustomers((custRes.data ?? []) as Customer[]);
        setBookings((bookRes.data ?? []) as unknown as BookingWithRelations[]);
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

  const bookingsByCustomer = useMemo(() => {
    const map = new Map<string, BookingWithRelations[]>();
    for (const b of bookings) {
      const list = map.get(b.customer_id);
      if (list) list.push(b);
      else map.set(b.customer_id, [b]);
    }
    return map;
  }, [bookings]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.alternate_phone ?? '').toLowerCase().includes(q) ||
        (c.address ?? '').toLowerCase().includes(q),
    );
  }, [customers, search]);

  function openNewModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(customer: Customer) {
    setEditing(customer);
    setForm({
      name: customer.name,
      phone: customer.phone ?? '',
      alternate_phone: customer.alternate_phone ?? '',
      address: customer.address ?? '',
      gstin: customer.gstin ?? '',
      notes: customer.notes ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    setFormError(null);

    const name = form.name.trim();
    if (!name) {
      setFormError(t.customers.validation.nameRequired);
      return;
    }

    let phone: string | null = null;
    if (form.phone.trim()) {
      const normalized = normalizePhoneInput(form.phone);
      if (!normalized || !/^\d{10}$/.test(normalized)) {
        setFormError(t.customers.validation.phoneInvalid);
        return;
      }
      phone = normalized;
    }

    let altPhone: string | null = null;
    if (form.alternate_phone.trim()) {
      const normAlt = normalizePhoneInput(form.alternate_phone);
      if (!normAlt || !/^\d{10}$/.test(normAlt)) {
        setFormError(t.profile.validation.altPhoneInvalid);
        return;
      }
      altPhone = normAlt;
    }

    if (phone) {
      const dup = customers.find(
        (c) =>
          c.id !== editing?.id &&
          normalizePhoneInput(c.phone ?? '') === phone,
      );
      if (dup) {
        setFormError(`${dup.name} (${dup.phone})`);
        return;
      }
    }

    const fullPayload = {
      name,
      phone,
      alternate_phone: altPhone,
      address: form.address.trim() || null,
      gstin: form.gstin.trim().toUpperCase() || null,
      notes: form.notes.trim() || null,
    };

    const v2Payload = {
      name,
      phone,
      address: form.address.trim() || null,
      gstin: form.gstin.trim().toUpperCase() || null,
    };

    setSaving(true);
    try {
      if (editing) {
        let { data, error: updateError } = await supabase
          .from('customers')
          .update(fullPayload)
          .eq('id', editing.id)
          .select('*')
          .single<Customer>();

        if (updateError && isMissingSchemaError(updateError)) {
          const retry = await supabase
            .from('customers')
            .update(v2Payload)
            .eq('id', editing.id)
            .select('*')
            .single<Customer>();
          data = retry.data;
          updateError = retry.error;
        }

        if (updateError || !data) {
          setFormError(updateError?.message ?? 'Update failed');
          return;
        }
        setCustomers((prev) =>
          prev
            .map((c) => (c.id === data!.id ? data! : c))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      } else {
        let { data, error: insertError } = await supabase
          .from('customers')
          .insert({ ...fullPayload, owner_id: user.id })
          .select('*')
          .single<Customer>();

        if (insertError && isMissingSchemaError(insertError)) {
          const retry = await supabase
            .from('customers')
            .insert({ ...v2Payload, owner_id: user.id })
            .select('*')
            .single<Customer>();
          data = retry.data;
          insertError = retry.error;
        }

        if (insertError || !data) {
          setFormError(insertError?.message ?? 'Save failed');
          return;
        }
        setCustomers((prev) =>
          [...prev, data!].sort((a, b) => a.name.localeCompare(b.name)),
        );
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const historyBookings = useMemo(
    () => (historyCustomer ? bookingsByCustomer.get(historyCustomer.id) ?? [] : []),
    [historyCustomer, bookingsByCustomer],
  );

  const ledgerStats = useMemo(() => {
    let upcomingCount = 0;
    let completedCount = 0;
    let totalBilledP = 0;
    let adjustableAdvancesP = 0;
    let bookingFeesP = 0;
    let totalPaymentsP = 0;
    let refundsP = 0;
    let outstandingP = 0;

    const allPayments: Array<{
      booking: BookingWithRelations;
      payment: PaymentSummary;
    }> = [];

    for (const b of historyBookings) {
      const bStatus = resolveIndependentBookingStatus(b);
      const jStatus = resolveIndependentJourneyStatus(b);
      if (bStatus !== 'cancelled' && jStatus === 'not_started') upcomingCount += 1;
      if (jStatus === 'completed') completedCount += 1;

      const fin = bookingFinance(b);
      if (bStatus !== 'cancelled') {
        totalBilledP += toPaise(fin.grandTotalPayable);
        bookingFeesP += toPaise(fin.separateBookingFee);
      }
      adjustableAdvancesP += toPaise(fin.adjustableFarePayments);
      totalPaymentsP += toPaise(fin.netPaymentsReceived);
      refundsP += toPaise(fin.refundsTotal);
      outstandingP += toPaise(fin.totalOutstanding);

      for (const p of b.payments ?? []) {
        if (p.transaction_status === 'reversed' || p.transaction_status === 'failed') {
          continue;
        }
        allPayments.push({ booking: b, payment: p });
      }
    }

    allPayments.sort((a, b) =>
      (b.payment.paid_on ?? '').localeCompare(a.payment.paid_on ?? ''),
    );

    return {
      totalBookings: historyBookings.length,
      upcomingCount,
      completedCount,
      totalBilled: fromPaise(totalBilledP),
      adjustableAdvances: fromPaise(adjustableAdvancesP),
      bookingFees: fromPaise(bookingFeesP),
      totalPayments: fromPaise(totalPaymentsP),
      refunds: fromPaise(refundsP),
      outstanding: fromPaise(outstandingP),
      allPayments,
    };
  }, [historyBookings]);

  const statementWaUrl = useMemo(() => {
    if (!historyCustomer) return '#';
    const lines = [
      `*${profile?.business_name || t.appName} — ${t.bookingV3.sections.customerLedger}*`,
      `${historyCustomer.name}${historyCustomer.phone ? ` (${historyCustomer.phone})` : ''}`,
      `${t.bookingV3.reports.bookedValue}: ${formatINR(ledgerStats.totalBilled)}`,
      `${t.bookingV3.reports.cashReceived}: ${formatINR(ledgerStats.totalPayments)}`,
      `${t.bookingV3.reports.receivables}: ${formatINR(ledgerStats.outstanding)}`,
      profile?.upi_id && ledgerStats.outstanding > 0
        ? `UPI: ${profile.upi_id}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    return buildWhatsAppUrl(historyCustomer.phone, lines);
  }, [historyCustomer, ledgerStats, profile, t]);

  const inputClass =
    'min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20';

  const topAddAction = (
    <button
      type="button"
      onClick={openNewModal}
      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-xs font-bold text-[var(--on-primary)] transition-transform active:scale-[0.98] hover:bg-[var(--primary-hover)]"
    >
      <PlusIcon className="h-4 w-4" />
      <span>{t.customers.addButton}</span>
    </button>
  );

  return (
    <Page
      title={t.customers.title}
      subtitle={t.customers.subtitle}
      backTo="/more"
      actions={topAddAction}
    >
      {customers.length > 0 ? (
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.customers.searchPlaceholder}
            className="min-h-[48px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-24 pl-11 text-base text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-1 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg px-2.5 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-sunken)]"
            >
              {t.common.clear}
            </button>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<UsersIcon className="h-7 w-7" />}
          title={t.customers.emptyTitle}
          description={t.customers.emptyDescription}
        />
      ) : filteredCustomers.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-7 w-7" />}
          title={t.customers.noSearchTitle}
          description={t.customers.noSearchDescription}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filteredCustomers.map((customer) => {
            const custBookings = bookingsByCustomer.get(customer.id) ?? [];
            const pending = customerPendingBalance(custBookings);
            const telHref = toTelHref(customer.phone);

            return (
              <article
                key={customer.id}
                className="flex flex-col justify-between rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
                style={{ boxShadow: 'var(--shadow-sm)' }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-sm font-bold text-[var(--on-primary)]">
                        {(customer.name?.trim().slice(0, 2) || 'CU').toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h2 className="break-words text-base leading-snug font-bold text-[var(--text)]">
                          {customer.name}
                        </h2>
                        {customer.phone ? (
                          <p className="font-mono text-sm text-[var(--text-muted)]">
                            {customer.phone}
                            {customer.alternate_phone
                              ? ` · ${customer.alternate_phone}`
                              : ''}
                          </p>
                        ) : null}
                        {customer.address ? (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {customer.address}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-[var(--surface-sunken)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)] tabular-nums">
                      {custBookings.length} {t.customers.bookingsCount}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-[var(--surface-sunken)] px-3 py-2 text-sm tabular-nums">
                    <span className="text-[var(--text-muted)]">
                      {t.customers.pendingBalance}
                    </span>
                    <span
                      className={`font-bold ${
                        pending > 0
                          ? 'text-[var(--warning)]'
                          : pending < 0
                            ? 'text-[var(--info)]'
                            : 'text-[var(--success)]'
                      }`}
                    >
                      {pending > 0
                        ? formatINR(pending)
                        : pending < 0
                          ? `${t.customers.refundDueLabel}: ${formatINR(Math.abs(pending))}`
                          : t.customers.settledLabel}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {telHref ? (
                    <a
                      href={telHref}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--success)] px-3 text-sm font-semibold text-[var(--on-success)]"
                    >
                      <PhoneIcon className="h-4 w-4" />
                      <span>{t.customers.callButton}</span>
                    </a>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setHistoryCustomer(customer);
                      setLedgerTab('bookings');
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-sm font-semibold text-[var(--text)]"
                  >
                    {t.bookingV3.sections.customerLedger}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(customer)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 text-sm font-semibold text-[var(--text)]"
                  >
                    {t.common.edit}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        title={editing ? t.customers.editTitle : t.customers.newTitle}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-3.5">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1">
            <label htmlFor="c-name" className="block text-sm font-medium text-[var(--text)]">
              {t.customers.nameLabel} *
            </label>
            <input
              id="c-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={t.customers.namePlaceholder}
              className={inputClass}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="c-phone" className="block text-sm font-medium text-[var(--text)]">
                {t.customers.phoneLabel}
              </label>
              <input
                id="c-phone"
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder={t.customers.phonePlaceholder}
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="c-alt-phone"
                className="block text-sm font-medium text-[var(--text)]"
              >
                {t.bookingV3.fields.alternateMobile}
              </label>
              <input
                id="c-alt-phone"
                type="tel"
                inputMode="numeric"
                value={form.alternate_phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, alternate_phone: e.target.value }))
                }
                placeholder={t.customers.phonePlaceholder}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="c-address" className="block text-sm font-medium text-[var(--text)]">
              {t.customers.addressLabel}
            </label>
            <textarea
              id="c-address"
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder={t.customers.addressPlaceholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2.5 text-base text-[var(--text)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="c-gstin" className="block text-sm font-medium text-[var(--text)]">
                {t.bill.gstinLabel}
              </label>
              <input
                id="c-gstin"
                type="text"
                value={form.gstin}
                onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))}
                placeholder="Optional"
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="c-notes" className="block text-sm font-medium text-[var(--text)]">
                {t.bookingV3.fields.customerNotes}
              </label>
              <input
                id="c-notes"
                type="text"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={t.bookings.notePlaceholder}
                className={inputClass}
              />
            </div>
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

      {/* Consolidated Customer Ledger Sheet */}
      <BottomSheet
        open={historyCustomer !== null}
        title={
          historyCustomer
            ? `${historyCustomer.name} — ${t.bookingV3.sections.customerLedger}`
            : ''
        }
        onClose={() => setHistoryCustomer(null)}
      >
        {historyCustomer ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums sm:grid-cols-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-2.5">
                <p className="text-[var(--text-muted)]">{t.customers.bookingsCount}</p>
                <p className="font-bold text-[var(--text)]">
                  {ledgerStats.totalBookings} ({ledgerStats.upcomingCount}{' '}
                  {t.bookingV3.statuses.operational.upcoming})
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-2.5">
                <p className="text-[var(--text-muted)]">{t.bookingV3.reports.bookedValue}</p>
                <p className="font-bold text-[var(--text)]">
                  {formatINR(ledgerStats.totalBilled)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-2.5">
                <p className="text-[var(--text-muted)]">{t.bookingV3.reports.cashReceived}</p>
                <p className="font-bold text-[var(--success)]">
                  {formatINR(ledgerStats.totalPayments)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-2.5">
                <p className="text-[var(--text-muted)]">{t.bookingV3.reports.receivables}</p>
                <p
                  className={`font-extrabold ${
                    ledgerStats.outstanding > 0
                      ? 'text-[var(--warning)]'
                      : 'text-[var(--success)]'
                  }`}
                >
                  {formatINR(ledgerStats.outstanding)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
              <span>
                {t.bookingV3.reports.adjustableAdvances}:{' '}
                <strong className="text-[var(--text)]">
                  {formatINR(ledgerStats.adjustableAdvances)}
                </strong>
                {' · '}
                {t.bookingV3.reports.bookingFeeRevenue}:{' '}
                <strong className="text-[var(--text)]">
                  {formatINR(ledgerStats.bookingFees)}
                </strong>
                {ledgerStats.refunds > 0 ? (
                  <>
                    {' · '}
                    {t.bookingV3.reports.refunds}:{' '}
                    <strong className="text-[var(--text)]">
                      {formatINR(ledgerStats.refunds)}
                    </strong>
                  </>
                ) : null}
              </span>
              {historyCustomer.phone ? (
                <a
                  href={statementWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[var(--success)] px-3 font-bold text-[var(--on-success)]"
                >
                  <Icon name="message" size={16} />
                  <span>{t.bill.whatsappButton}</span>
                </a>
              ) : null}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setLedgerTab('bookings')}
                className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold ${
                  ledgerTab === 'bookings'
                    ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                    : 'border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                }`}
              >
                {t.nav.bookings} ({historyBookings.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerTab('payments')}
                className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold ${
                  ledgerTab === 'payments'
                    ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                    : 'border border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text)]'
                }`}
              >
                {t.bookingV3.sections.paymentHistory} ({ledgerStats.allPayments.length})
              </button>
            </div>

            {ledgerTab === 'bookings' ? (
              historyBookings.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                  {t.customers.noBookingsYet}
                </p>
              ) : (
                <div className="space-y-3">
                  {historyBookings.map((b) => {
                    const fin = bookingFinance(b);
                    return (
                      <div
                        key={b.id}
                        className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/bookings/${b.id}`}
                            className="font-semibold text-[var(--text)] underline-offset-2 hover:underline"
                          >
                            {b.booking_number ? `${b.booking_number} · ` : ''}
                            {formatDateDDMMYYYY(b.start_at)}
                          </Link>
                          <BookingStatusBadge
                            status={b.status}
                            fullyPaid={fin.paymentStatus === 'fully_paid'}
                          />
                        </div>
                        <p className="text-[var(--text)]">
                          {b.pickup}
                          {b.drop_place ? ` → ${b.drop_place}` : ''}
                        </p>
                        {b.vehicle ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            {b.vehicle.name} ({b.vehicle.reg_number})
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium tabular-nums">
                          <span className="text-[var(--text-muted)]">
                            {t.customers.totalLabel}: {formatINR(fin.grandTotalPayable)} ·{' '}
                            {t.bookings.paidLabel}: {formatINR(fin.netPaymentsReceived)}
                          </span>
                          <span
                            className={
                              fin.totalOutstanding > 0
                                ? 'font-bold text-[var(--warning)]'
                                : 'font-bold text-[var(--success)]'
                            }
                          >
                            {t.customers.dueLabel}: {formatINR(fin.totalOutstanding)}
                          </span>
                        </div>
                        {fin.totalOutstanding > 0 && b.status !== 'cancelled' ? (
                          <button
                            type="button"
                            onClick={() => setPayBooking(b)}
                            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--success)] px-3 text-xs font-bold text-[var(--on-success)]"
                          >
                            <Icon name="wallet" size={16} />
                            <span>{t.bookingV3.actions.recordPayment}</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )
            ) : ledgerStats.allPayments.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                {t.bill.noPayments}
              </p>
            ) : (
              <div className="space-y-2">
                {ledgerStats.allPayments.map(({ booking: b, payment: p }) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2.5 text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-bold text-[var(--text)]">
                        {p.receipt_number ? `${p.receipt_number} · ` : ''}
                        {b.booking_number || formatDateDDMMYYYY(b.start_at)}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {formatDateDDMMYYYY(p.paid_on)} · {t.bookings.paymentModes[p.mode]}
                        {p.category
                          ? ` · ${t.bookingV3.paymentCategories[p.category] ?? p.category}`
                          : ''}
                      </p>
                    </div>
                    <strong className="text-sm text-[var(--success)]">
                      {formatINR(Number(p.amount))}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </BottomSheet>

      {payBooking ? (
        <RecordPaymentModal
          open={Boolean(payBooking)}
          booking={payBooking}
          onClose={() => setPayBooking(null)}
          onSaved={(savedPay, queued) => {
            const target = payBooking;
            const prevOut = toPaise(bookingFinance(target).totalOutstanding);
            const nextRem = fromPaise(
              Math.max(0, prevOut - toPaise(Number(savedPay.amount ?? 0))),
            );
            setPayBooking(null);
            if (!queued) {
              setReceiptInfo({
                booking: target,
                payment: savedPay,
                remaining: nextRem,
              });
            } else {
              showToast({ message: t.bookingV3.sync.pendingBanner });
            }
            void loadData();
          }}
        />
      ) : null}

      <PaymentReceiptModal
        open={Boolean(receiptInfo)}
        booking={receiptInfo?.booking ?? null}
        payment={receiptInfo?.payment ?? null}
        businessName={profile?.business_name || t.appName}
        remainingBalance={receiptInfo?.remaining ?? 0}
        onClose={() => setReceiptInfo(null)}
      />
    </Page>
  );
}
