import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { formatINR, formatDateTimeIST } from '../lib/format';
import { Icon } from '../components/Icon';
import { bookingFinance } from '../lib/customerBalance';
import type { BookingWithRelations } from '../types/database';
type Receipt = BookingWithRelations & { brand: string; car: string };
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
    void supabase.rpc('read_receipt_v9', { p_token: token }).then(({ data, error }) => {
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
  return (
    <main className="desk51 frame51">
      <div id="bill-sheet">
        <div className="row51">
          <img width="125" src="/brand/generated/logo-light.png" alt="SafarBook" />
          <small>Booking receipt</small>
        </div>
        <section className="hero51">
          <small>{data.booking_number}</small>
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
          {[data.pickup, ...(data.via_stops || []), data.drop_place].map((x, i) => (
            <h2 key={i}>
              <Icon name="mapPin" size={16} />
              {x}
            </h2>
          ))}
        </section>
        <section className="box51">
          {Object.entries({
            'Journey fare': f.journeyTotal,
            'Booking fee': f.separateBookingFee,
            Received: f.netPaymentsReceived,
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
