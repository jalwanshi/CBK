import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import {
    CheckCircle2,
    CarFront,
    CalendarDays,
    Download,
    ShieldCheck,
    ReceiptText,
} from 'lucide-react';

import { supabase } from '../lib/supabase';
import { bookingFinance } from '../lib/customerBalance';
import {
    formatINR,
    formatDateTimeIST,
} from '../lib/format';

import type {
    BookingWithRelations,
} from '../types/database';

type ReceiptData = BookingWithRelations & {
    brand: string;
    car: string;
};

export function BookingReceiptPage() {
    const { token } = useParams<{ token: string }>();

    const [receipt, setReceipt] =
        useState<ReceiptData | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;

        async function loadReceipt() {
            setLoading(true);
            setError('');
            setReceipt(null);

            try {
                if (!supabase || !token) {
                    throw new Error('Invalid receipt');
                }

                const { data, error } = await supabase.rpc(
                    'read_receipt_v9',
                    {
                        p_token: token,
                    },
                );

                if (error || !data) {
                    throw new Error('Receipt unavailable');
                }

                if (active) {
                    setReceipt(data as ReceiptData);
                }
            } catch {
                if (active) {
                    setError(
                        'This receipt is unavailable. Check your connection or request a new link from the operator.',
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        void loadReceipt();

        return () => {
            active = false;
        };
    }, [token]);

    if (loading) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-amber-500" />

                    <p className="mt-4 text-sm font-semibold text-slate-600">
                        Preparing your receipt...
                    </p>
                </div>
            </div>
        );
    }

    if (error || !receipt) {
        return (
            <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
                <div className="max-w-sm rounded-3xl bg-white p-7 text-center shadow-sm">
                    <ReceiptText
                        size={42}
                        className="mx-auto text-amber-500"
                    />

                    <h2 className="mt-4 text-lg font-bold text-slate-900">
                        Receipt unavailable
                    </h2>

                    <p className="mt-2 text-sm text-slate-500">
                        {error}
                    </p>

                    <button
                        onClick={() => window.location.reload()}
                        className="mt-5 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white"
                    >
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const finance = bookingFinance(receipt);

    const initials = receipt.brand
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join('')
        .toUpperCase();

    const locations = [
        receipt.pickup,
        ...(receipt.via_stops ?? []),
        receipt.drop_place,
    ].filter(Boolean);

    const completed =
        receipt.journey_status === 'completed';

    return (
        <main
            className="sb-receipt min-h-dvh px-3 py-5"
            style={{
                background: '#F2F5F9',
                color: '#0B1F3A',
                fontFamily: "'Plus Jakarta Sans', sans-serif",
            }}
        >
            <style>{`
        .sb-receipt {
          color-scheme: light;
          overflow-wrap: anywhere;
        }

        .sb-receipt-card {
          animation: receiptEnter .32s ease-out;
        }

        @keyframes receiptEnter {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .sb-receipt-card {
            animation: none;
          }
        }

        @media print {
          .sb-receipt {
            background: white !important;
            padding: 0 !important;
            min-height: auto !important;
          }

          .sb-receipt-card {
            box-shadow: none !important;
            animation: none !important;
          }

          .receipt-actions {
            display: none !important;
          }

          .sb-receipt * {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
        }
      `}</style>

            <div className="mx-auto max-w-[420px]">

                {/* SafarBook Branding */}

                <div className="mb-4 flex items-center justify-between px-1">
                    <img
                        src="/brand/generated/logo-light.png"
                        alt="SafarBook"
                        className="h-7 w-auto"
                    />

                    <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <ShieldCheck size={15} />
                        Digital Receipt
                    </div>
                </div>

                <article className="sb-receipt-card overflow-hidden rounded-[24px] bg-white shadow-lg">

                    {/* Business Branding */}

                    <header
                        className="p-5 text-white"
                        style={{
                            background:
                                'linear-gradient(135deg,#0B1F3A,#17375C)',
                        }}
                    >
                        <div className="flex items-center gap-3">

                            <div
                                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold"
                                style={{
                                    background: '#D4A24C',
                                    color: '#0B1F3A',
                                }}
                            >
                                {initials}
                            </div>

                            <div className="min-w-0">
                                <h1 className="text-[16px] font-extrabold leading-snug">
                                    {receipt.brand}
                                </h1>

                                <p className="mt-1 text-[11px] text-slate-300">
                                    Booking Confirmation
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">

                            <div>
                                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">
                                    Booking ID
                                </p>

                                <p className="mt-1 text-sm font-bold">
                                    {receipt.booking_number}
                                </p>
                            </div>

                            <div className="flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-2 text-xs font-bold text-emerald-300">
                                <CheckCircle2 size={15} />

                                {completed
                                    ? 'Completed'
                                    : receipt.journey_status === 'in_progress'
                                        ? 'In Progress'
                                        : 'Confirmed'}
                            </div>

                        </div>
                    </header>

                    {/* Journey Details */}

                    <section className="space-y-4 p-5">

                        <div className="flex items-center gap-3">

                            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
                                <CalendarDays size={19} />
                            </div>

                            <div>
                                <p className="text-[11px] text-slate-500">
                                    Journey Date & Time
                                </p>

                                <p className="mt-0.5 text-[13px] font-bold">
                                    {formatDateTimeIST(receipt.start_at)}
                                </p>
                            </div>

                        </div>

                        <div className="flex items-center gap-3">

                            <div className="rounded-xl bg-slate-100 p-2.5">
                                <CarFront size={19} />
                            </div>

                            <div>
                                <p className="text-[11px] text-slate-500">
                                    Booked Vehicle
                                </p>

                                <p className="mt-0.5 text-[13px] font-bold">
                                    {receipt.car}
                                </p>
                            </div>

                        </div>

                        {/* Route */}

                        <div className="rounded-2xl bg-slate-50 p-4">

                            {locations.map((location, index) => (
                                <div
                                    key={index}
                                    className="flex gap-3"
                                >
                                    <div className="flex flex-col items-center">

                                        <div
                                            className="mt-1.5 h-3 w-3 shrink-0 rounded-full border-[3px]"
                                            style={{
                                                borderColor:
                                                    index === 0
                                                        ? '#16A34A'
                                                        : index === locations.length - 1
                                                            ? '#DC2626'
                                                            : '#D4A24C',
                                            }}
                                        />

                                        {index < locations.length - 1 && (
                                            <div className="my-1 min-h-6 flex-1 border-l-2 border-dashed border-slate-300" />
                                        )}

                                    </div>

                                    <div
                                        className={
                                            index < locations.length - 1
                                                ? 'pb-4'
                                                : ''
                                        }
                                    >
                                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                            {index === 0
                                                ? 'Pickup'
                                                : index === locations.length - 1
                                                    ? 'Destination'
                                                    : 'Via'}
                                        </p>

                                        <p className="mt-1 text-sm font-bold">
                                            {location}
                                        </p>
                                    </div>
                                </div>
                            ))}

                        </div>

                    </section>

                    {/* Payment Summary */}

                    <section className="mx-5 border-t border-dashed border-slate-300 py-4">

                        <h2 className="mb-4 text-sm font-extrabold">
                            Payment Summary
                        </h2>

                        <div className="space-y-3 text-[13px]">

                            <div className="flex justify-between gap-3">
                                <span className="text-slate-500">
                                    Journey Fare
                                </span>

                                <strong>
                                    {formatINR(finance.journeyTotal)}
                                </strong>
                            </div>

                            {finance.separateBookingFee > 0 && (
                                <div className="flex justify-between gap-3">
                                    <span className="text-slate-500">
                                        Booking Fee
                                    </span>

                                    <strong>
                                        {formatINR(finance.separateBookingFee)}
                                    </strong>
                                </div>
                            )}

                            <div className="flex justify-between gap-3">
                                <span className="font-semibold text-emerald-700">
                                    Payment Received
                                </span>

                                <strong className="text-emerald-700">
                                    {formatINR(finance.netPaymentsReceived)}
                                </strong>
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3">
                                <span className="font-bold">
                                    Balance Due
                                </span>

                                <span className="text-xl font-extrabold">
                                    {formatINR(finance.totalOutstanding)}
                                </span>
                            </div>

                        </div>

                    </section>

                    {/* Footer */}

                    <footer className="border-t border-slate-100 px-5 py-4 text-center">

                        <p className="text-xs font-bold">
                            Thank you for choosing {receipt.brand}
                        </p>

                        <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                            This is a booking confirmation receipt.
                            Final invoice is issued separately.
                        </p>

                        <p className="mt-3 text-[11px] text-slate-400">
                            Powered by{' '}
                            <strong style={{ color: '#0B1F3A' }}>
                                Safar
                                <span style={{ color: '#D4A24C' }}>
                                    Book
                                </span>
                            </strong>
                        </p>

                    </footer>

                </article>

                <button
                    type="button"
                    onClick={() => window.print()}
                    className="receipt-actions mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold shadow-sm active:scale-[0.98]"
                    style={{
                        background: '#D4A24C',
                        color: '#0B1F3A',
                    }}
                >
                    <Download size={18} />
                    Download / Print Receipt
                </button>

            </div>
        </main>
    );
}