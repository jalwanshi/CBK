import { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../lib/supabase';
import { formatINR as money, formatDateTimeIST as date } from '../lib/format';
import { Icon } from '../components/Icon';
import './connect.css';
export type Route = { from: string; to: string; km: number };
export type Car = {
  id: string;
  name: string;
  base: number;
  rate: number;
  seats: number;
  available: boolean;
};
export type Site = {
  paytm?: 'stage' | 'live' | null;
  logo?: string;
  brand: string;
  phone: string;
  terms: string;
  routes: Route[];
};
export type Quote = Omit<Site, 'routes'> & {
  paymentRef?: string;
  route: Route;
  car: string;
  upi: string;
  type: string;
  km: number;
  rate: number;
  base: number;
  total: number;
  advance: number;
  due: number;
};
export type RequestRow = {
  gateway?: import('./Paytm').Gateway;
  token: string;
  quote: Quote;
  starts: string;
  ends: string;
  pickup: string;
  destination: string;
  until: string;
  server: string;
  utr: string;
  message: string;
  refund: string;
  invoice?: { id: string; token: string; number: string };
  receipt: string;
  state: string;
};
export const trip = (q: Quote) =>
  q.type === 'round_trip' ? 'Round trip' : 'One way';
export async function rpc<T>(
  role: 'guest' | 'owner',
  op: string,
  args: object = {},
): Promise<T> {
  if (!supabase) throw Error('Missing Supabase configuration');
  const { data, error } = await supabase.rpc('connect_' + role, { op, args });
  if (error)
    throw Error(
      error.code === 'P0001'
        ? error.message
        : error.code === 'PGRST202'
          ? 'Install migration 013 first.'
          : 'Unable to complete this step. Refresh or contact the operator before paying again.',
    );
  return data;
}
export function QR({ value, download }: { value: string; download?: boolean }) {
  const [src, set] = useState('');
  useEffect(() => {
    let live = true;
    set('');
    QRCode.toDataURL(value, {
      width: 840,
      margin: 4,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (live) set(url);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [value]);
  return src ? (
    <div className="cxQR">
      <img
        alt={
          download
            ? 'Scan to open booking website'
            : 'Scan with UPI to pay advance'
        }
        src={src}
      />
      {download && (
        <a download="Booking-QR.png" href={src}>
          <Icon name="download" /> Download QR
        </a>
      )}
    </div>
  ) : null;
}
export function Copy({ value, label }: { value: string; label: string }) {
  const [status, set] = useState('');
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set('Copied');
        } catch {
          set('Select & copy manually');
        }
        setTimeout(() => set(''), 2200);
      }}
    >
      <Icon name="copy" size={16} />
      {status || label}
    </button>
  );
}
export function Breakdown({ q }: { q: Quote }) {
  return (
    <section className="cxCost">
      <strong>
        <Icon name="receipt" /> Fare estimate
      </strong>
      <div>
        {trip(q)} · {q.route.km} km × {q.type === 'round_trip' ? 2 : 1}
        <b>{q.km} km</b>
      </div>
      <div>
        Base charge · once<b>{money(q.base)}</b>
      </div>
      <div>
        {q.km} km × {money(q.rate)}
        <b>{money(q.total - q.base)}</b>
      </div>
      <div>
        Estimated total<b>{money(q.total)}</b>
      </div>
      <div className="cxGold">
        5% advance<b>{money(q.advance)}</b>
      </div>
      <div>
        After verified advance<b>{money(q.due)}</b>
      </div>
      <small>
        Advance counts toward the fare. Actual distance and agreed extras may
        change the final invoice.
      </small>
    </section>
  );
}
export function Itinerary({ r }: { r: RequestRow }) {
  const stop = (city: string, detail: string) =>
    !detail?.trim() || city.trim().toLowerCase() === detail.trim().toLowerCase()
      ? city
      : city + ' · ' + detail;
  return (
    <div className="cxTrip">
      <strong>
        <Icon name="car" />
        {r.quote.car} · {trip(r.quote)}
      </strong>
      <p>
        {stop(r.quote.route.from, r.pickup)} → {stop(r.quote.route.to, r.destination)}
        {r.quote.type === 'round_trip' ? ' → ' + r.quote.route.from : ''}
      </p>
      <small>
        {date(r.starts)} – {date(r.ends)} IST
      </small>
    </div>
  );
}
export const track = (slug: string, token: string) =>
  location.origin + '/book/' + slug + '#track=' + token;

export async function compress(file: File, limit = 940) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.7);
}
