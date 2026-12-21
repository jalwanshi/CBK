import { Options, GatewayCard, restoreTracking } from './Paytm';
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
  const [token, set] = useState(restoreTracking);
  useEffect(() => {
    const read = () => set(restoreTracking());
    if (token && token !== 'missing' && location.hash.startsWith('#paytm='))
      history.replaceState(
        history.state,
        '',
        location.pathname + '#track=' + token,
      );
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return (
    <main className="cx cxPublic">
      {token === 'missing' ? (
        <div className="cxBox">
          <h2>Return to your booking</h2>
          <p>
            Open the original tracking link in the same browser to see your
            status. If debited, do not pay again. Share this order ID with the
            operator.
          </p>
          <strong>{location.hash.slice(7)}</strong>
        </div>
      ) : token ? (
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
  const [clock, setClock] = useState(Date.now);
  const today = local(new Date(clock)).slice(0, 10);
  const [picker, showPicker] = useState<'pickup' | 'end' | null>('pickup');
  const [endMonth, showEndMonth] = useState('');
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const [month, M] = useState(today.slice(0, 7) + '-01'),
    [day, D] = useState(''),
    [pickup, H] = useState('09:00'),
    [drop, J] = useState('19:00'),
    [days, Z] = useState(0);
  const [gateway, chooseGateway] = useState(false);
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
      .then((s) => {
        set(s);
        chooseGateway(s.paytm === 'live');
      })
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
  const ending = picker === 'end';
  const endDate = day ? moveDay(day, days) : '';
  const viewed = ending ? endMonth : month;
  const dateObj = new Date(viewed + 'T00:00:00Z');
  const monthStart = (d: string) => d.slice(0, 7) + '-01';
  const pretty = (d: string) =>
    new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  const lastDay = day ? moveDay(day, 30) : '';
  const lastMonth = String(+today.slice(0, 4) + 2) + today.slice(4, 7) + '-01';
  function advance(n: number) {
    const next = new Date(dateObj);
    next.setUTCMonth(next.getUTCMonth() + n);
    const value = next.toISOString().slice(0, 10);
    if (ending) showEndMonth(value);
    else {
      M(value);
      C(undefined);
    }
  }
  function pick(d: string) {
    if (ending) Z(Math.round((Date.parse(d) - Date.parse(day)) / 86400000));
    else D(d);
    showPicker(null);
  }
  const selected = calendar?.find((d) => d.day === day);
  const tooSoon = !!data.start && Date.parse(data.start) < clock + 45 * 60000;
  const dayReady =
    !!selected && selected.count > 0 && valid && !tooSoon && !picker;
  const minutes =
    data.start && data.end
      ? (Date.parse(data.end) - Date.parse(data.start)) / 60000
      : 0;
  const span = [
    Math.floor(minutes / 60) ? Math.floor(minutes / 60) + ' hr' : '',
    minutes % 60 ? (minutes % 60) + ' min' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const length = new Date(
    Date.UTC(dateObj.getUTCFullYear(), dateObj.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const slots = Array.from({ length }, (_, i) => moveDay(viewed, i));
  const feedback =
    !pickup || !drop
      ? 'Enter both times.'
      : !valid
        ? days === 30
          ? 'Trips can last up to 30 days. Choose an earlier end time.'
          : 'End time must be after pickup. For an overnight trip, choose Next day.'
        : tooSoon
          ? 'Choose a pickup at least 45 minutes from now.'
          : selected?.count === 0
            ? 'No cars free for these hours. Change the time or pickup date.'
            : selected?.count === -1
              ? 'This pickup is outside the booking window. Choose another date.'
              : '';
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
              channel: gateway ? 'paytm' : 'manual',
              environment: gateway ? site.paytm : undefined,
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
            <div className="cxPlanner">
              <div className="cxPlanTitle">
                <h2>Schedule your ride</h2>
                <small>India time · IST</small>
              </div>
              <div className="cxPlanFields">
                {(['pickup', 'end'] as const).map((kind) => {
                  const first = kind === 'pickup',
                    date = first ? day : endDate;
                  return (
                    <div key={kind} className="cxLeg">
                      <button
                        type="button"
                        disabled={busy || (!first && !day)}
                        aria-expanded={picker === kind}
                        onClick={() => {
                          if (day && picker === kind) {
                            if (first) M(monthStart(day));
                            showPicker(null);
                            return;
                          }
                          if (first && day) M(monthStart(day));
                          if (!first) {
                            showEndMonth(monthStart(endDate));
                            M(monthStart(day));
                          }
                          showPicker(kind);
                        }}
                      >
                        <span>
                          <Icon name="calendar" size={16} />
                          {first ? 'Pickup date' : 'Trip end date'}
                        </span>
                        <strong>
                          {date
                            ? pretty(date)
                            : first
                              ? 'Select date'
                              : 'Same day'}
                        </strong>
                      </button>
                      <label>
                        {first ? 'Pickup time' : 'End time'}
                        <input
                          type="time"
                          required
                          disabled={busy}
                          value={first ? pickup : drop}
                          onClick={(e) => {
                            if (
                              e.currentTarget.matches(':focus') &&
                              !window.matchMedia('(pointer: coarse)').matches
                            ) {
                              try {
                                e.currentTarget.showPicker?.();
                              } catch {
                                /* Native editing remains available. */
                              }
                            }
                          }}
                          onChange={(e) => {
                            if (e.target.value !== (first ? pickup : drop))
                              C(undefined);
                            (first ? H : J)(e.target.value);
                          }}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
              {day && (
                <div className="cxQuick">
                  {['Same day', 'Next day'].map((text, n) => (
                    <button
                      key={text}
                      type="button"
                      disabled={busy}
                      aria-pressed={!ending && days === n}
                      onClick={() => {
                        M(monthStart(day));
                        Z(n);
                        showPicker(null);
                      }}
                    >
                      {text}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={days > 1 || ending}
                    onClick={() => {
                      M(monthStart(day));
                      showEndMonth(monthStart(endDate));
                      showPicker('end');
                    }}
                  >
                    Other date
                  </button>
                </div>
              )}
              {picker && (
                <div className="cxPicker">
                  <b>
                    {ending
                      ? 'When will the trip finish?'
                      : 'Choose your pickup date'}
                  </b>
                  <div className="cxMonth">
                    <button
                      type="button"
                      aria-label="Previous month"
                      disabled={
                        viewed <= monthStart(ending ? day : today) || busy
                      }
                      onClick={() => advance(-1)}
                    >
                      <Icon name="arrowLeft" size={18} />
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
                        viewed >= (ending ? monthStart(lastDay) : lastMonth) ||
                        busy
                      }
                      onClick={() => advance(1)}
                    >
                      <Icon name="arrowRight" size={18} />
                    </button>
                  </div>
                  <div className="cxGrid">
                    {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((x) => (
                      <span key={x}>{x}</span>
                    ))}
                    {slots.map((d, i) => {
                      const count = calendar?.find((x) => x.day === d)?.count;
                      const disabled = ending
                        ? d < day || d > lastDay
                        : d < today;
                      const available = !!count && count > 0;
                      const hint =
                        ending || disabled
                          ? ''
                          : !valid
                            ? ''
                            : count === undefined
                              ? ''
                              : available
                                ? count +
                                  (count === 1 ? ' car free' : ' cars free')
                                : count === 0
                                  ? 'Full'
                                  : 'Change time';
                      return (
                        <button
                          type="button"
                          key={d}
                          disabled={disabled || busy}
                          aria-pressed={d === (ending ? endDate : day)}
                          aria-label={pretty(d) + ' ' + hint}
                          style={
                            i === 0
                              ? {
                                  gridColumnStart:
                                    ((dateObj.getUTCDay() + 6) % 7) + 1,
                                }
                              : undefined
                          }
                          onClick={() => pick(d)}
                        >
                          <b>{i + 1}</b>
                          {!ending && (
                            <small>
                              {hint && available ? (
                                <>
                                  <Icon name="car" size={16} />
                                  {count}
                                </>
                              ) : hint === 'Full' ? (
                                'Full'
                              ) : hint ? (
                                '–'
                              ) : (
                                ''
                              )}
                            </small>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <small>
                    {ending
                      ? 'Select the last date you need the car. Up to 30 days.'
                      : !valid
                        ? 'Set valid times to check availability.'
                        : calendar
                          ? 'Car counts show availability for your selected hours. Book at least 45 minutes ahead.'
                          : error
                            ? 'Availability could not be loaded.'
                            : 'Checking availability…'}
                  </small>
                </div>
              )}
              {feedback && (
                <div className="cxPlanNote" role="alert">
                  <Icon name="info" size={18} />
                  {feedback}
                </div>
              )}
              {error && !calendar && valid && (
                <button type="button" onClick={() => refresh(retry + 1)}>
                  Retry availability
                </button>
              )}
              {day && !picker && valid && !tooSoon && (
                <div className="cxPlanSummary" aria-live="polite">
                  <div>
                    <Icon name="clock" size={18} />
                    <span>{span}</span> total
                  </div>
                  <div>
                    <Icon name="car" size={18} />
                    {selected
                      ? selected.count > 0
                        ? selected.count +
                          (selected.count === 1
                            ? ' car available'
                            : ' cars available')
                        : 'Unavailable'
                      : error
                        ? 'Check failed'
                        : 'Checking…'}
                  </div>
                </div>
              )}
            </div>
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
            {site.paytm && (
              <Options
                mode={site.paytm}
                selected={gateway}
                change={chooseGateway}
              />
            )}
            <strong>Cancellation & extra charges</strong>
            <p>{site.terms}</p>
            <label className="cxCheck">
              <input type="checkbox" required />I accept these terms. My contact
              and route details will be shared with {site.brand} after the
              advance is verified.
            </label>
            <button className="cxAction" disabled={busy}>
              {busy
                ? 'Verifying route…'
                : (gateway ? 'Continue to Paytm · ' : 'Continue to UPI · ') +
                  money(q.advance)}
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
  if (r.gateway)
    return (
      <Shell
        site={q}
        step={['ready', 'pending'].includes(r.gateway.state) ? 3 : 4}
      >
        <GatewayCard r={r} seconds={seconds} refresh={() => run('status')} />
        {error && <p role="alert">{error}</p>}
      </Shell>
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
