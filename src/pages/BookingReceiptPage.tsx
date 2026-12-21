import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { formatINR, formatDateTimeIST } from '../lib/format';
import { Icon } from '../components/Icon';
import { bookingFinance } from '../lib/customerBalance';
import type { BookingWithRelations } from '../types/database';
type Receipt = BookingWithRelations & {
  brand: string;
  car: string;
  operator_phone?: string;
  operator_logo?: string;
  online?: {
    gateway?: string;
    payment_no?: string;
    rider: string;
    advance: number;
    total: number;
    km: number;
    rate: number;
    base: number;
    utr: string;
    type: string;
    submitted: string;
    terms: string;
  };
};
export function BookingReceiptPage() {
  const { token } = useParams();
  const [data, set] = useState<Receipt | null>(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined);
    if (!supabase || !token) {
      set(null);
      return;
    }
    void supabase
      .rpc('read_receipt_v9', { p_token: token })
      .then(({ data, error }) => {
        if (active) set(error ? null : data);
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);
  if (!data)
    return (
      <main className="desk51 frame51">
        <div>
          {data === undefined ? (
            'Preparing receipt…'
          ) : (
            <>
              <p>Receipt unavailable or expired.</p>
              <button onClick={() => retry(attempt + 1)}>Retry</button>
            </>
          )}
        </div>
      </main>
    );
  const f = bookingFinance(data);
  const web = data.online;
  const stops = [
    data.pickup,
    ...(data.via_stops || []),
    data.drop_place,
  ].filter(Boolean);
  const phone = data.operator_phone?.replace(/[^0-9+]/g, '');
  const done = data.journey_status === 'completed';
  return (
    <main className="pass54">
      <article id="bill-sheet" className="ticket54">
        <div className="ticketBrand">
          <img
            width="110"
            src="/brand/generated/logo-light.png"
            alt="SafarBook"
          />
          <b>Booking receipt</b>
        </div>
        <section className="ticketTop">
          <div>
            {data.operator_logo ? (
              <img width="44" src={data.operator_logo} alt="" />
            ) : (
              <span>
                <Icon name="car" size={24} />
              </span>
            )}
            <div>
              <h1>{data.brand}</h1>
              <small>{data.booking_number}</small>
            </div>
          </div>
          <div>
            <strong>
              <Icon name="checkCircle" size={16} />
              {done
                ? 'Trip completed'
                : data.journey_status === 'in_progress'
                  ? 'On trip'
                  : 'Confirmed'}
            </strong>
            {web && (
              <b>{web.type === 'round_trip' ? 'Round trip' : 'One way'}</b>
            )}
          </div>
        </section>
        <section className="ticketBody">
          <div className="ticketSchedule">
            <div>
              <small>Pickup · IST</small>
              <b>{formatDateTimeIST(data.start_at)}</b>
            </div>
            <div>
              <small>Vehicle</small>
              <b>{data.car}</b>
            </div>
          </div>
          <ol>
            {stops.map((stop, i) => (
              <li key={i}>
                <small>
                  {i === 0 ? 'Pickup' : i === stops.length - 1 ? 'Drop' : 'Via'}
                </small>
                <b>{stop}</b>
              </li>
            ))}
          </ol>
          {web && (
            <p>
              {web.rider} · Scheduled end {formatDateTimeIST(data.end_at)} IST
            </p>
          )}
        </section>
        <section className="ticketMoney">
          <div>
            <span>Journey fare</span>
            <b>{formatINR(f.journeyTotal)}</b>
          </div>
          {f.separateBookingFee > 0 && (
            <div>
              <span>Booking fee</span>
              <b>{formatINR(f.separateBookingFee)}</b>
            </div>
          )}
          <div>
            <span>Received incl. advances</span>
            <b>{formatINR(f.netPaymentsReceived)}</b>
          </div>
          <div>
            <span>
              {f.excessPayment > 0 ? 'Excess payment' : 'Balance due'}
            </span>
            <strong>
              {formatINR(
                f.excessPayment > 0 ? f.excessPayment : f.totalOutstanding,
              )}
            </strong>
          </div>
        </section>
        <section className="ticketFoot">
          {web && (
            <div className="proof54">
              <p>
                <b>Original estimate</b> {formatINR(web.base)} base +{' '}
                {web.km / (web.type === 'round_trip' ? 2 : 1)} km ×{' '}
                {web.type === 'round_trip' ? 2 : 1} × {formatINR(web.rate)}/km ={' '}
                {formatINR(web.total)}
              </p>
              <p>
                <b>
                  <Icon name="checkCircle" size={16} />
                  5% UPI advance · {formatINR(web.advance)}
                </b>
                {web.payment_no} ·
                {web.gateway === 'paytm' ? 'Paytm ref' : 'UTR'} ••••
                {String(web.utr || '').slice(-4)}
              </p>
              <p>
                {web.gateway === 'paytm' ? 'Verified' : 'Submitted'}{' '}
                {formatDateTimeIST(web.submitted)} IST ·{' '}
                {web.gateway === 'paytm'
                  ? 'Paytm UPI verified.'
                  : 'Verified by operator.'}{' '}
                Included in payment history.
              </p>
              <p style={{ whiteSpace: 'pre-line' }}>
                <b>Agreed terms</b> {web.terms}
              </p>
            </div>
          )}
          <p>
            {done
              ? 'Booking receipt only. Contact the operator for your final invoice.'
              : 'Booking confirmation only. Final invoice after the trip.'}
          </p>
        </section>
      </article>
      <div className="ticketActions">
        {phone && (
          <a href={'tel:' + phone}>
            <Icon name="phone" size={18} />
            Call operator
          </a>
        )}
        <button onClick={() => window.print()}>
          <Icon name="print" size={18} />
          Print / Save PDF
        </button>
      </div>
    </main>
  );
}
