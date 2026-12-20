import { lazy, Suspense, useState, useEffect, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import {
  compress,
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
import { coord, mapKey } from '../lib/tripMap';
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
        {['Journey', 'Car', 'Details', 'Payment', 'Status'].map((x, i) => (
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
                  'Choose your car',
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
function Search({ slug }: { slug: string }) {
  const [site, set] = useState<Site>(),
    [step, go] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [index, choose] = useState(0),
    [round, toggle] = useState(true),
    [start, S] = useState(''),
    [end, E] = useState(''),
    [cars, list] = useState<Car[]>([]),
    [car, select] = useState<Car>(),
    [name, N] = useState(''),
    [phone, P] = useState(''),
    [pickup, A] = useState(''),
    [destination, B] = useState(''),
    [maps, map] = useState(false);
  useEffect(() => {
    rpc<Site>('guest', 'site', { slug })
      .then(set)
      .catch((e) => fail(e.message));
  }, [slug]);
  if (!site) return <Loading error={error} />;
  const route = site.routes[index],
    type = round ? 'round_trip' : 'one_way';
  const data = { slug, route, type, start: iso(start), end: iso(end) };
  const quote = (v: Car): Quote => ({
    ...site,
    route,
    type,
    upi: '',
    car: v.name,
    ...webFare(v.base, v.rate, route.km, round),
  });
  async function next() {
    wait(true);
    fail('');
    try {
      if (step === 0) {
        list(await rpc<Car[]>('guest', 'cars', data));
        go(1);
      }
      if (step === 2 && site && car) {
        const r = await rpc<{ token: string }>('guest', 'hold', {
          ...data,
          brand: site.brand,
          terms: site.terms,
          agree: true,
          total: quote(car).total,
          car: car.id,
          name,
          phone,
          pickup,
          destination,
        });
        location.replace('#track=' + r.token);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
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
          <Icon name="arrowLeft" /> Back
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
            <h2>Where are you going?</h2>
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
            <label>
              Route
              <select
                value={index}
                onChange={(e) => {
                  choose(+e.target.value);
                  A('');
                  B('');
                }}
              >
                {site.routes.map((r, i) => (
                  <option key={i} value={i}>
                    {r.from} → {r.to}
                  </option>
                ))}
              </select>
            </label>
            <p>
              <Icon name="mapPin" size={16} />
              {route.km} km each way{round ? ' · Return to ' + route.from : ''}
            </p>
            <div className="cxPair">
              <label>
                Pickup · IST
                <input
                  required
                  type="datetime-local"
                  min={local(new Date(Date.now() + 45 * 60000))}
                  value={start}
                  onChange={(e) => S(e.target.value)}
                />
              </label>
              <label>
                {round ? 'Return by' : 'Drop by'} · IST
                <input
                  required
                  type="datetime-local"
                  value={end}
                  min={start}
                  onChange={(e) => E(e.target.value)}
                />
              </label>
            </div>
            <small>
              Book at least 45 minutes ahead. Include stops in your end time.
            </small>
            <button className="cxAction" disabled={busy}>
              {busy ? 'Checking…' : 'Check availability'}{' '}
              <Icon name="arrowRight" />
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <h2>
              {route.from} → {route.to}
            </h2>
            <small>
              {round ? 'Round trip' : 'One way'} ·{' '}
              {cars.filter((c) => c.available).length} available for your dates
            </small>
            {cars.map((v) => (
              <section key={v.id} className="cxCar">
                <strong>
                  <Icon name="car" />
                  {v.name} · {v.seats} seats
                </strong>
                {v.available ? (
                  <>
                    <Breakdown q={quote(v)} />
                    <button
                      type="button"
                      className="cxAction"
                      onClick={() => {
                        select(v);
                        go(2);
                      }}
                    >
                      Choose {v.name}
                      <Icon name="chevronRight" />
                    </button>
                  </>
                ) : (
                  <p>Unavailable for this time</p>
                )}
              </section>
            ))}
            {!cars.some((c) => c.available) && (
              <button type="button" onClick={() => go(0)}>
                Change dates
              </button>
            )}
          </>
        )}
        {step === 2 && car && (
          <>
            <h2>Passenger details</h2>
            <div className="cxPair">
              <label>
                Full name
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <label>
                Mobile · +91
                <input
                  type="tel"
                  autoComplete="tel-national"
                  required
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => P(e.target.value)}
                />
              </label>
            </div>
            <label>
              Pickup in {route.from}
              <input
                required
                minLength={2}
                maxLength={160}
                placeholder="Address or landmark"
                value={pickup}
                onChange={(e) => A(e.target.value)}
              />
            </label>
            <label>
              Drop in {route.to}
              <input
                required
                minLength={2}
                maxLength={160}
                placeholder="Address or landmark"
                value={destination}
                onChange={(e) => B(e.target.value)}
              />
            </label>
            {mapKey && (
              <button type="button" onClick={() => map(true)}>
                <Icon name="mapPin" /> Pick points on map
              </button>
            )}
            <small>
              Map points help your driver. The operator’s published route
              distance sets the estimate.
            </small>
            <strong>
              {car.name} · {start.replace('T', ' ')} to {end.replace('T', ' ')}{' '}
              IST
            </strong>
            <Breakdown q={quote(car)} />
            <strong>Operator terms</strong>
            <p>{site.terms}</p>
            <label className="cxCheck">
              <input type="checkbox" required />I accept the terms and agree to
              share my details with {site.brand}. The operator will verify my
              payment.
            </label>
            <button disabled={busy} className="cxAction">
              {busy
                ? 'Checking slot…'
                : 'Hold for 10 min · ' + money(quote(car).advance)}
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
            labels={[pickup || route.from, destination || route.to]}
            close={() => map(false)}
            onApply={({ points }) => {
              const label = (i: number) =>
                points[i].label.slice(0, 120) + ' (' + coord(points[i]) + ')';
              A(label(0));
              B(label(1));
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
    [proof, file] = useState<File>(),
    [now, tick] = useState(Date.now()),
    [offset, diff] = useState(0);
  async function run(op: string) {
    wait(true);
    fail('');
    try {
      const row = await rpc<RequestRow>('guest', op, {
        token,
        utr,
        proof: op === 'submit' && proof ? await compress(proof) : null,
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
      tr: q.paymentRef || ('SB'+token.slice(0,8)),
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
      <h2>{hold ? 'Pay ' + money(q.advance) + ' directly' : label[r.state]}</h2>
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
          <QR value={pay} />
          <strong>
            {q.brand} · {q.upi}
          </strong>
          <a className="cxAction" href={pay}>
            Open UPI app · {money(q.advance)}
          </a>
          <Copy value={q.upi} label="Copy UPI ID" />
          <small>
            Check the bank payee and amount. Pay once. Return here with your
            bank reference. Never share your PIN.
          </small>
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
          <label>
            Payment screenshot · optional
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => file(e.target.files?.[0])}
            />
          </label>
          <small>
            Crop out unrelated details. Only the operator reviews your proof.
          </small>
          <button className="cxAction" disabled={busy}>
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
