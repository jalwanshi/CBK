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
  return (
    <main className="desk51 frame51">
      <div id="bill-sheet">
        <div className="row51">
          <img
            width="125"
            src="/brand/generated/logo-light.png"
            alt="SafarBook"
          />
          <small>Booking receipt</small>
        </div>
        <section className="hero51">
          <small>{data.booking_number}</small>
          {data.operator_logo && (
            <img width="48" src={data.operator_logo} alt="" />
          )}
          <h1>{data.brand}</h1>
          <h2>
            <Icon name="checkCircle" />
            {data.journey_status === 'completed'
              ? 'Trip completed'
              : data.journey_status === 'in_progress'
                ? 'On trip'
                : 'Confirmed'}
          </h2>
        </section>
        <section className="box51">
          <h2>
            <Icon name="calendar" />
            {formatDateTimeIST(data.start_at)}
          </h2>
          <h2>
            <Icon name="car" />
            {data.car}
          </h2>
          {[data.pickup, ...(data.via_stops || []), data.drop_place].map(
            (x, i) => (
              <h2 key={i}>
                <Icon name="mapPin" size={16} />
                {x}
              </h2>
            ),
          )}
        </section>
        <section className="box51">
          {web && (
            <div className="receipt52">
              <strong>
                {web.type === 'round_trip' ? 'Round trip' : 'One way'} ·{' '}
                {data.operator_phone}
              </strong>
              <p>Passenger · {web.rider}</p>
              <p>Scheduled end · {formatDateTimeIST(data.end_at)} IST</p>
              <p>
                <b>Original estimate</b> {formatINR(web.base)} base +{' '}
                {web.km / (web.type === 'round_trip' ? 2 : 1)} km ×{' '}
                {web.type === 'round_trip' ? 2 : 1} × {formatINR(web.rate)}/km ={' '}
                {formatINR(web.total)}
              </p>
              <p>
                <b><Icon name="checkCircle" size={16}/>5% UPI advance · {formatINR(web.advance)}</b>{web.payment_no} ·
                UTR ••••{web.utr}
              </p>
              <p>
                Submitted {formatDateTimeIST(web.submitted)} IST · Verified by
                operator. Included in payment history.
              </p>
              <p style={{ whiteSpace: 'pre-line' }}>
                <b>Agreed terms</b>{web.terms}
              </p>
            </div>
          )}
          {Object.entries({
            'Journey fare': f.journeyTotal,
            'Booking fee': f.separateBookingFee,
            'Net received incl. advances': f.netPaymentsReceived,
            'Balance due': f.totalOutstanding,
          }).map(([k, v]) => (
            <div className="row51" key={k}>
              {k}
              <strong>{formatINR(v)}</strong>
            </div>
          ))}
        </section>
        <p>Booking confirmation only. Final invoice after the trip.</p>
        <button className="gold51 print:hidden" onClick={() => window.print()}>
          <Icon name="print" />
          Print / Save PDF
        </button>
      </div>
    </main>
  );
}
