import { describe, expect, it } from 'vitest';
import {
  buildBillWhatsAppSummary,
  buildPublicReceiptUrl,
  buildUpiUri,
  buildWhatsAppUrl,
  classifyBillCategory,
  extractIndian10Digits,
} from './billLinks';

describe('billLinks', () => {
  it('builds URL-encoded UPI URI when balance > 0 and upiId exists', () => {
    const uri = buildUpiUri({
      upiId: 'rajesh@okaxis',
      businessName: 'Bhiti Tour & Travels',
      balance: 3000,
      billNo: 12,
    });
    expect(uri).toBe(
      'upi://pay?pa=rajesh%40okaxis&pn=Bhiti%20Tour%20%26%20Travels&am=3000&cu=INR&tn=Bill-12',
    );
  });

  it('returns null UPI URI when balance <= 0 or upiId missing', () => {
    expect(
      buildUpiUri({
        upiId: 'rajesh@okaxis',
        businessName: 'Test',
        balance: 0,
        billNo: 1,
      }),
    ).toBeNull();
    expect(
      buildUpiUri({
        upiId: null,
        businessName: 'Test',
        balance: 1500,
        billNo: 1,
      }),
    ).toBeNull();
  });

  it('builds WhatsApp URL with 91 prefix for 10-digit Indian phone numbers', () => {
    expect(extractIndian10Digits('+91 98765 43210')).toBe('9876543210');
    const url = buildWhatsAppUrl('+91 98765 43210', 'Bill #5 Total ₹4,000');
    expect(url).toBe(
      'https://wa.me/919876543210?text=Bill%20%235%20Total%20%E2%82%B94%2C000',
    );
  });

  it('formats concise bill WhatsApp summary', () => {
    const text = buildBillWhatsAppSummary({
      businessName: 'Bhiti Travels',
      billNo: 4,
      customerName: 'Ramesh',
      vehicleLabel: 'Ertiga (UP45AB1234)',
      startAt: '2026-04-03T09:00:00+05:30',
      endAt: '2026-04-03T20:00:00+05:30',
      pickup: 'Bhiti',
      dropPlace: 'Lucknow',
      total: 4000,
      paid: 1000,
      balance: 3000,
      upiId: 'bhiti@upi',
    });
    expect(text).toContain('Bhiti Travels - Bill #4');
    expect(text).toContain('03-04-2026');
    expect(text).toContain('Balance: ₹3,000');
    expect(text).toContain('SafarBook');
  });

  it('supports FY formatted bill numbers like SB/2026-27/0001 in UPI URI and WhatsApp summary', () => {
    const uri = buildUpiUri({
      upiId: 'rajesh@okaxis',
      businessName: 'Bhiti Travels',
      balance: 2500,
      billNo: 'SB/2026-27/0001',
    });
    expect(uri).toContain('tn=Bill-SB%2F2026-27%2F0001');

    const text = buildBillWhatsAppSummary({
      businessName: 'Bhiti Travels',
      billNo: 'SB/2026-27/0001',
      customerName: 'Ramesh',
      vehicleLabel: 'Ertiga (UP45AB1234)',
      startAt: '2026-12-12T00:00:00+05:30',
      endAt: '2026-12-13T00:00:00+05:30',
      pickup: 'Bhiti',
      dropPlace: 'Ayodhya',
      total: 3000,
      paid: 500,
      balance: 2500,
      upiId: 'rajesh@okaxis',
    });
    expect(text).toContain('Bhiti Travels - Bill SB/2026-27/0001');
    expect(text).toContain('Bill Type:');
  });

  it('classifies advance, partial payment, fully completed, overdue and cancelled bills and appends public link', () => {
    expect(
      classifyBillCategory({
        status: 'confirmed',
        paid: 500,
        balance: 2500,
        startAt: '2026-12-20T00:00:00+05:30',
        endAt: '2026-12-21T00:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('advance');

    expect(
      classifyBillCategory({
        status: 'completed',
        paid: 1500,
        balance: 1500,
        startAt: '2026-12-15T00:00:00+05:30',
        endAt: '2026-12-16T00:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('partial');

    expect(
      classifyBillCategory({
        status: 'completed',
        paid: 3000,
        balance: 0,
        startAt: '2026-12-10T00:00:00+05:30',
        endAt: '2026-12-11T00:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('fully_completed');

    expect(
      classifyBillCategory({
        status: 'completed',
        paid: 500,
        balance: 2500,
        startAt: '2026-12-10T00:00:00+05:30',
        endAt: '2026-12-11T00:00:00+05:30',
        todayYmd: '2026-12-15',
      }),
    ).toBe('overdue');

    const msg = buildBillWhatsAppSummary({
      businessName: 'Bhiti Travels',
      billNo: 'SB/2026-27/0009',
      customerName: 'Amit',
      vehicleLabel: 'Ertiga',
      startAt: '2026-12-20T00:00:00+05:30',
      endAt: '2026-12-21T00:00:00+05:30',
      pickup: 'Bhiti',
      dropPlace: 'Lucknow',
      total: 5000,
      paid: 1000,
      balance: 4000,
      upiId: 'bhiti@upi',
      bookingStatus: 'confirmed',
      billUrl: 'https://safarbook.app/public-bill/123?t=abc',
      todayYmd: '2026-12-15',
    });
    expect(msg).toContain('Advance Bill');
    expect(msg).toContain('View & Download Full Bill: https://safarbook.app/public-bill/123?t=abc');

    expect(
      buildPublicReceiptUrl('bill-1', 'tok-2', 'https://cbk-psi.vercel.app', true),
    ).toBe('https://cbk-psi.vercel.app/public-bill/bill-1?t=tok-2&doc=receipt');
    expect(
      buildPublicReceiptUrl('bill-1', 'tok-2', 'https://cbk-psi.vercel.app/', false),
    ).toBe('https://cbk-psi.vercel.app/public-bill/bill-1?t=tok-2');
  });
});

