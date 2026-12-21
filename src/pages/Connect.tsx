import { lazy, Suspense, useState, useEffect, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import {
  Breakdown,
  Copy,
  QR,
  rpc,
  Itinerary,
  type RequestRow,
  type Site,
  type Car,
  type Quote,
} from './connectShared';
import { webFare } from '../lib/fare';
import {
  formatINR as money,
  fromISTDateTimeInput as iso,
  toISTDateTimeInput as local,
} from '../lib/format';
import { Icon } from '../components/Icon';
import { supabase } from '../lib/supabase';
import { formatDateTimeIST } from '../lib/format';
import { duration, mapKey, type TripMap } from '../lib/tripMap';
const Planner = lazy(() => import('../components/TripPlanner'));
export default function Connect() {
  const { slug } = useParams();
  const [token, set] = useState(() =>
    new URLSearchParams(location.hash.slice(1)).get('track'),
  );
  useEffect(() => {
    const read = () =>
      set(new URLSearchParams(location.hash.slice(1)).get('track'));
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return (
    <main className="cx cxPublic">
      {token ? (
        <Tracking key={token} token={token} />
      ) : (
        <Search key={slug} slug={slug!} />
      )}
    </main>
  );
}
function Shell({
  site,
  children,
  step,
}: {
  site: Pick<Site, 'brand' | 'phone' | 'logo'>;
  children: ReactNode;
  step: number;
}) {
  useEffect(() => {
    const prev = document.title;
    document.title = site.brand + ' • Car booking';
    return () => {
      document.title = prev;
    };
  }, [site.brand]);
  useEffect(() => {
    document.querySelector('.cxPublic')?.scrollTo(0, 0);
  }, [step]);
  return (
    <div className="cxWrap">
      <header>
        {site.logo ? (
          <img
            className="cxMark"
            style={{ objectFit: 'contain' }}
            src={site.logo}
            alt=""
          />
        ) : (
          <span className="cxMark">
            {site.brand
              .split(/\s+/)
              .slice(0, 2)
              .map((x) => x[0])
              .join('')
              .toUpperCase()}
          </span>
        )}
        <div>
          <h1>{site.brand}</h1>
          <small>Direct car bookings</small>
        </div>
        <a
          href={'tel:' + site.phone.replace(/[^+0-9]/g, '')}
          aria-label="Call operator"
        >
          <Icon name="phone" />
        </a>
      </header>
      <nav>
        {['Dates', 'Car & map', 'Details', 'Payment', 'Status'].map((x, i) => (
          <span
            key={x}
            className={step >= i ? 'filled' : ''}
            aria-current={step === i ? 'step' : undefined}
          >
            {x}
          </span>
        ))}
      </nav>
      <div className="cxLayout">
        <aside>
          <div className="cxScene">
            <small>PRIVATE CAR SERVICE</small>
            <h2>
              {
                [
                  'Plan your ride',
                  'Plan your route',
                  'Your journey',
                  'Reserve your ride',
                  'Your request',
                ][step]
              }
            </h2>
            <img src="/brand/generated/hero-suv.webp" alt="" />
          </div>
          <p>
            <Icon name="phone" size={16} /> {site.phone}
          </p>
          <small>Booked directly with {site.brand}</small>
        </aside>
        <article key={step}>{children}</article>
      </div>
      <footer>
        Powered by{' '}
        <b>
          Safar<span>Book</span>
        </b>
      </footer>
    </div>
  );
}
function Loading({ error }: { error: string }) {
  return (
    <div className="cxBox" role="status">
      <Icon name="route" />
      {error || 'Preparing your journey…'}
      {error && <button onClick={() => location.reload()}>Try again</button>}
    </div>
  );
}
type Day = { day: string; count: number };
const moveDay = (date: string, n: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000)
    .toISOString()
    .slice(0, 10);
function Search({ slug }: { slug: string }) {
  const today = local(new Date()).slice(0, 10);
  const [month, M] = useState(today.slice(0, 7) + '-01'),
    [day, D] = useState(''),
    [pickup, H] = useState('09:00'),
    [drop, J] = useState('19:00'),
    [days, Z] = useState(0);
  const [site, set] = useState<Site>(),
    [step, go] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [round, toggle] = useState(true),
    [cars, list] = useState<Car[]>([]),
    [car, select] = useState<Car>(),
    [name, N] = useState(''),
    [phone, P] = useState(''),
    [maps, map] = useState(false),
    [road, R] = useState<TripMap>(),
    [calendar, C] = useState<Day[]>(),
    [retry, refresh] = useState(0);
  const start = day + 'T' + pickup,
    end = (day ? moveDay(day, days) : '') + 'T' + drop;
  const valid =
    !!pickup &&
    !!drop &&
    (days > 0 || pickup < drop) &&
    (days < 30 || drop <= pickup);
  useEffect(() => {
    rpc<Site>('guest', 'site', { slug })
      .then(set)
      .catch((e) => fail(e.message));
  }, [slug]);
  useEffect(() => {
    if (step !== 0 || !site) return;
    let live = true;
    C(undefined);
    fail('');
    if (!valid) return;
    const timer = setTimeout(() => {
      rpc<Day[]>('guest', 'calendar', { slug, month, pickup, drop, days })
        .then((rows) => {
          if (live) {
            C(rows);
            D((d) => (rows.some((x) => x.day === d && x.count > 0) ? d : ''));
          }
        })
        .catch((e) => {
          if (live) fail(e.message);
        });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [slug, site, step, month, pickup, drop, days, retry, valid]);
  if (!site) return <Loading error={error} />;
  const type = round ? 'round_trip' : 'one_way',
    data = { slug, type, start: iso(start), end: iso(end) };
  const km = road ? Math.round(road.meters / 100) / 10 : 0;
  const q: Quote | undefined =
    car && road
      ? {
          ...site,
          route: { from: 'Pickup', to: 'Drop', km },
          type,
          upi: '',
          car: car.name,
          ...webFare(car.base, car.rate, km, round),
        }
      : undefined;
  const timeNeeded = road
    ? Math.ceil((road.seconds * (round ? 2 : 1)) / 60)
    : 0;
  const enough =
    !!data.start &&
    !!data.end &&
    Date.parse(data.end) - Date.parse(data.start) >= timeNeeded * 60000;
  const dateObj = new Date(month + 'T00:00:00Z');
  function advance(n: number) {
    const next = new Date(dateObj);
    next.setUTCMonth(next.getUTCMonth() + n);
    M(next.toISOString().slice(0, 10));
    D('');
  }
  const dayReady = calendar?.some((d) => d.day === day && d.count > 0);
  async function next() {
    if (busy) return;
    fail('');
    wait(true);
    try {
      if (step === 0 && dayReady) {
        const rows = await rpc<Car[]>('guest', 'cars', data);
        list(rows);
        select(
          rows.filter((c) => c.available).length === 1
            ? rows.find((c) => c.available)
            : undefined,
        );
        go(1);
      } else if (step === 1 && q && enough && km > 0) go(2);
      else if (step === 2 && q && road && car && site) {
        const { data: res, error: err } = await supabase!.functions.invoke(
          'map-checkout',
          {
            body: {
              ...data,
              brand: site.brand,
              terms: site.terms,
              agree: true,
              total: q.total,
              previewKm: km,
              car: car.id,
              name,
              phone,
              points: road.points,
            },
          },
        );
        if (err || !res?.token)
          throw Error(
            res?.error ||
              'Map checkout unavailable. Refresh availability or contact the operator.',
          );
        location.replace('#track=' + res.token);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const schedule = (
    <div className="cxSchedule">
      <Icon name="calendar" />
      <div>
        {formatDateTimeIST(data.start)} → {formatDateTimeIST(data.end)} IST
      </div>
    </div>
  );
  return (
    <Shell site={site} step={step}>
      {step > 0 && (
        <button
          className="cxText"
          disabled={busy}
          onClick={() => {
            fail('');
            go(step - 1);
          }}
        >
          <Icon name="arrowLeft" />{' '}
          {step === 1 ? 'Change dates' : 'Change car or route'}
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void next();
        }}
      >
        {step === 0 && (
          <>
            <h2>When do you travel?</h2>
            <div className="cxTimes">
              <label>
                Pickup · IST
                <input
                  type="time"
                  required
                  value={pickup}
                  onChange={(e) => H(e.target.value)}
                />
              </label>
              <label>
                End · IST
                <input
                  required
                  type="time"
                  value={drop}
                  onChange={(e) => J(e.target.value)}
                />
              </label>
            </div>
            <label className="cxDays">
              Trip ends
              <select value={days} onChange={(e) => Z(+e.target.value)}>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i} value={i}>
                    {i === 0
                      ? 'Same day'
                      : i === 1
                        ? 'Next day'
                        : i + ' days later'}
                  </option>
                ))}
              </select>
            </label>
            <div className="cxMonth">
              <button
                type="button"
                aria-label="Previous month"
                disabled={month <= today.slice(0, 7) + '-01' || busy}
                onClick={() => advance(-1)}
              >
                ‹
              </button>
              <b>
                {dateObj.toLocaleString('en-IN', {
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </b>
              <button
                type="button"
                aria-label="Next month"
                disabled={
                  month.slice(0, 7) >=
                    String(+today.slice(0, 4) + 2) + today.slice(4, 7) || busy
                }
                onClick={() => advance(1)}
              >
                ›
              </button>
            </div>
            {!valid ? (
              <p role="alert">
                Choose a later end time or a different end day. Maximum 30 days.
              </p>
            ) : !calendar ? (
              <div className="cxWait">
                {error ? (
                  <button type="button" onClick={() => refresh(retry + 1)}>
                    Reload calendar
                  </button>
                ) : (
                  'Checking available cars…'
                )}
              </div>
            ) : (
              <div className="cxGrid">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((s) => (
                  <span key={s}>{s}</span>
                ))}
                {calendar.map((d, i) => (
                  <button
                    type="button"
                    key={d.day}
                    disabled={d.count <= 0 || busy}
                    aria-label={
                      d.day +
                      ' · ' +
                      (d.count < 0 ? 'Unavailable' : d.count + ' cars free')
                    }
                    aria-pressed={d.day === day}
                    style={
                      i === 0
                        ? {
                            gridColumnStart:
                              ((dateObj.getUTCDay() + 6) % 7) + 1,
                          }
                        : undefined
                    }
                    onClick={() => D(d.day)}
                  >
                    <b>{+d.day.slice(-2)}</b>
                    <small>
                      {d.count > 0 ? (
                        <>
                          <Icon name="car" size={16} />
                          {d.count}
                        </>
                      ) : d.count === 0 ? (
                        'Full'
                      ) : (
                        '–'
                      )}
                    </small>
                  </button>
                ))}
              </div>
            )}
            <small>
              Car counts match your selected hours. Choose a date at least 45
              minutes ahead.
            </small>
            {dayReady && schedule}
            <button disabled={!dayReady || !valid || busy} className="cxAction">
              {busy ? 'Checking…' : 'Choose a car'}
              <Icon name="arrowRight" />
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <h2>Select your car</h2>
            {schedule}
            {cars.map((v) => (
              <button
                key={v.id}
                type="button"
                className="cxPick"
                disabled={!v.available}
                aria-pressed={car?.id === v.id}
                onClick={() => select(v)}
              >
                <Icon name="car" />
                <span>
                  {v.name} · {v.seats} seats
                  <small>
                    {v.available
                      ? money(v.base) + ' base + ' + money(v.rate) + '/km'
                      : 'Unavailable'}
                  </small>
                </span>
                {car?.id === v.id && <Icon name="checkCircle" />}
              </button>
            ))}
            {!cars.some((c) => c.available) && (
              <button type="button" onClick={() => go(0)}>
                Check another date
              </button>
            )}
            {car && (
              <>
                <div className="cxTabs">
                  {[false, true].map((x) => (
                    <button
                      key={String(x)}
                      type="button"
                      aria-pressed={round === x}
                      onClick={() => toggle(x)}
                    >
                      <Icon name={x ? 'route' : 'arrowRight'} />
                      {x ? 'Round trip' : 'One way'}
                    </button>
                  ))}
                </div>
                <h2>Where are you going?</h2>
                <button
                  className="cxMap"
                  type="button"
                  disabled={!mapKey}
                  onClick={() => map(true)}
                >
                  <Icon name="mapPin" />
                  <span>
                    {road ? 'Edit pickup & drop' : 'Set pickup & drop on map'}
                    <small>Search, use GPS or place pins</small>
                  </span>
                  <Icon name="chevronRight" />
                </button>
                {!mapKey && (
                  <p role="alert">
                    Map service unavailable. Please contact the operator.
                  </p>
                )}
                {road && q && (
                  <>
                    <div className="cxTrip">
                      {road.points.map((p, i) => (
                        <div key={i}>
                          <b>{i ? 'B · Drop' : 'A · Pickup'}</b>
                          <p>{p.label}</p>
                        </div>
                      ))}
                      <strong>
                        <Icon name="clock" />
                        {duration(road.seconds * (round ? 2 : 1))} driving ·{' '}
                        {q.km} km
                      </strong>
                    </div>
                    {!enough && (
                      <p role="alert">
                        Your time window is too short. Allow more driving time
                        and stops.
                      </p>
                    )}
                    <Breakdown q={q} />
                    <button className="cxAction" disabled={!enough || km <= 0}>
                      Passenger details <Icon name="arrowRight" />
                    </button>
                  </>
                )}
              </>
            )}
          </>
        )}
        {step === 2 && car && road && q && (
          <>
            <h2>Passenger details</h2>
            {schedule}
            <strong>
              {car.name} · {round ? 'Round trip' : 'One way'}
            </strong>
            <p>
              {road.points[0].label} → {road.points[1].label}
            </p>
            <label>
              Full name
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                autoComplete="name"
                onChange={(e) => N(e.target.value)}
              />
            </label>
            <label>
              Mobile · +91
              <input
                type="tel"
                required
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                maxLength={10}
                value={phone}
                onChange={(e) => P(e.target.value)}
              />
            </label>
            <Breakdown q={q} />
            <strong>Cancellation & extra charges</strong>
            <p>{site.terms}</p>
            <label className="cxCheck">
              <input type="checkbox" required />I accept these terms. My contact
              and route details will be shared with {site.brand} after the
              operator verifies the advance.
            </label>
            <button className="cxAction" disabled={busy}>
              {busy
                ? 'Verifying route…'
                : 'Continue to UPI · ' + money(q.advance)}
              <Icon name="arrowRight" />
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
      {maps && (
        <Suspense fallback="Loading map…">
          <Planner
            guest
            lang="en"
            labels={road?.points.map((p) => p.label) || ['', '']}
            saved={road}
            close={() => map(false)}
            onApply={(value) => {
              R(value);
              map(false);
            }}
          />
        </Suspense>
      )}
    </Shell>
  );
}
function Tracking({ token }: { token: string }) {
  const [r, set] = useState<RequestRow>(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [utr, U] = useState(''),
    [now, tick] = useState(Date.now()),
    [offset, diff] = useState(0);
  async function run(op: string) {
    wait(true);
    fail('');
    try {
      const row = await rpc<RequestRow>('guest', op, {
        token,
        utr: op === 'submit' ? utr : undefined,
      });
      diff(Date.parse(row.server) - Date.now());
      tick(Date.now());
      set(row);
      if (op === 'release') location.replace(location.pathname);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run('status');
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!busy && r?.state === 'review') {
      const t = setTimeout(() => {
        if (!document.hidden) void run('status');
        else set({ ...r });
      }, 25000);
      return () => clearTimeout(t);
    }
  }, [busy, r]);
  if (!r) return <Loading error={error} />;
  const q = r.quote,
    hold = r.state === 'hold',
    seconds = Math.max(
      0,
      Math.ceil((Date.parse(r.until) - now - offset) / 1000),
    );
  const pay =
    'upi://pay?' +
    new URLSearchParams({
      pa: q.upi,
      pn: q.brand,
      am: q.advance.toFixed(2),
      cu: 'INR',
      tn: 'Trip ' + token.slice(0, 8),
      tr: q.paymentRef || 'SB' + token.slice(0, 8),
    })
      .toString()
      .replaceAll('+', '%20');
  const label: Record<string, string> = {
    review: 'Payment under review',
    confirmed: 'Booking confirmed',
    cancelled: 'Booking cancelled',
    clarify: 'Check your UTR',
    dispute: 'Contact the operator',
    declined: 'Request declined',
    refunded: 'Refund recorded',
  };
  return (
    <Shell site={q} step={hold ? 3 : 4}>
      <div className="cxPayment">
        <Icon
          name={
            hold ? 'wallet' : r.state === 'confirmed' ? 'checkCircle' : 'clock'
          }
          size={24}
        />
        <div>
          <small>{hold ? '5% ADVANCE · UPI' : 'BOOKING STATUS'}</small>
          <h2>
            {hold
              ? seconds
                ? money(q.advance)
                : 'Payment window closed'
              : label[r.state]}
          </h2>
        </div>
      </div>
      <small>
        Request {token.slice(0, 8).toUpperCase()} · Save this private link to
        return.
      </small>
      <Copy label="Copy tracking link" value={location.href} />
      <Itinerary r={r} />
      {hold && seconds > 0 && (
        <>
          <strong className="cxGold">
            <Icon name="clock" />
            Hold expires in {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, '0')}
          </strong>
          <section className="cxBank">
            <strong>
              <Icon name="landmark" /> Pay directly to {q.brand}
            </strong>
            <b>{q.upi}</b>
            <small>
              Check the payee shown by your bank. Stop if it does not match.
            </small>
            <a className="cxAction" href={pay}>
              <Icon name="wallet" />
              Pay with UPI app · {money(q.advance)}
            </a>
            <div className="cxDivider">OR SCAN WITH ANOTHER PHONE</div>
            <QR value={pay} />
            <Copy value={q.upi} label="Copy UPI ID" />
            <small>
              Pay once. If your phone doesn’t open an app, use the QR or copied
              ID. Return with the UTR. Enter your PIN only in your UPI app.
            </small>
          </section>
        </>
      )}
      {(hold || r.state === 'review') && !seconds && (
        <p role="alert">
          Hold expired. Do not pay. Already paid? Submit your UTR if needed and
          call the operator. Availability must be checked again.
        </p>
      )}
      {r.message && <p>Operator · {r.message}</p>}
      {r.refund && <p>Refund UTR · {r.refund}</p>}
      {(hold || r.state === 'clarify') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run('submit');
          }}
        >
          <label>
            Bank UTR · required
            <input
              required
              inputMode="numeric"
              pattern="[0-9]{12}"
              placeholder="12 digits from transaction details"
              maxLength={12}
              value={utr}
              onChange={(e) => U(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          {utr.length === 12 && new Set(utr).size < 2 && (
            <p role="alert">Enter the actual bank reference.</p>
          )}
          <small>
            Use the 12-digit UPI reference in your bank transaction details. A
            UTR starts manual verification. No PIN or screenshot needed.
          </small>
          <button
            className="cxAction"
            disabled={busy || utr.length !== 12 || new Set(utr).size < 2}
          >
            Submit UTR for verification
          </button>
          {hold && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run('release')}
            >
              I haven’t paid · Release slot
            </button>
          )}
        </form>
      )}
      {r.utr && <p>Submitted UTR · {r.utr}</p>}
      {r.state === 'review' && (
        <p>Booking awaits bank verification. Do not pay again.</p>
      )}
      {r.invoice && (
        <a
          className="cxAction"
          href={'/public-bill/' + r.invoice.id + '?t=' + r.invoice.token}
        >
          <Icon name="receipt" />
          Final invoice · {r.invoice.number}
        </a>
      )}
      {r.state === 'confirmed' && (
        <a className="cxAction" href={'/receipt/' + r.receipt}>
          <Icon name="receipt" />
          Open booking receipt
        </a>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={() => run('status')}>
        Refresh status
      </button>
      <Breakdown q={q} />
      <p>{q.terms}</p>
    </Shell>
  );
}
