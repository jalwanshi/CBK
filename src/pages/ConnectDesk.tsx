import { useState, useEffect } from 'react';
import { Page } from '../components/Page';
import { Icon } from '../components/Icon';
import { formatDateTimeIST as date, formatINR as money } from '../lib/format';
import {
  compress,
  Breakdown,
  Itinerary,
  Copy,
  QR,
  rpc,
  track,
  type Route,
  type Car,
  type RequestRow,
} from './connectShared';
type Entry = RequestRow & {
  number: string;
  booking: string;
  bookingStatus: string;
  created: string;
  submitted: string;
  until_at: string;
  rider: string;
  phone: string;
  hasProof: boolean;
  duplicate: boolean;
  refund_ref: string;
};
type Desk = {
  site: {
    logo?: string;
    live: boolean;
    slug: string;
    cars: string[];
    terms: string;
    routes: Route[];
  };
  brand: string;
  phone: string;
  upi: string;
  fleet: Car[];
  requests: Entry[];
};
const empty = { from: '', to: '', km: 0 };
export default function ConnectDesk() {
  const [desk, set] = useState<Desk>(),
    [tab, go] = useState('Reviews'),
    [routes, edit] = useState<Route[]>([empty]),
    [logo, L] = useState<string>(),
    [terms, T] = useState(''),
    [cars, C] = useState<string[]>([]),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [notice, notify] = useState('');
  async function run(op: string, args: object = {}) {
    wait(true);
    fail('');
    notify('');
    try {
      const d = await rpc<Desk>('owner', op, args);
      set(d);
      if (!desk || op === 'save') {
        edit(d.site.routes.length ? d.site.routes : [empty]);
        L(d.site.logo);
        T(d.site.terms);
        C(d.site.cars);
      }
      if (!desk && !d.site.live && !d.requests.length) go('Website');
      if (op !== 'list')
        notify(
          op === 'save'
            ? 'Website published'
            : op === 'confirm'
              ? 'Confirmed · payment and booking saved'
              : 'Updated',
        );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run('list');
  }, []);
  const link = location.origin + '/book/' + desk?.site.slug;
  const active = (r: Entry) =>
    ['review', 'clarify', 'dispute'].includes(r.state) ||
    (r.state === 'hold' && Date.parse(r.until_at) > Date.now());
  const rows =
    desk?.requests.filter((r) => active(r) === (tab === 'Reviews')) || [];
  return (
    <Page title="Online bookings" backTo="/more">
      <div className="cx cxDesk">
        {desk && (
          <>
            <div className="cxTabs">
              {['Reviews', 'History', 'Website'].map((x) => (
                <button
                  key={x}
                  aria-pressed={tab === x}
                  onClick={() => {
                    go(x);
                    fail('');
                    notify('');
                  }}
                >
                  {x}
                  {x === 'Reviews'
                    ? ' · ' +
                      desk.requests.filter((r) => r.state === 'review').length
                    : ''}
                </button>
              ))}
            </div>
            {tab === 'Website' ? (
              <div className="cxLayout">
                <aside>
                  <strong>
                    <Icon name="qrCode" />
                    {desk.site.live ? 'Published' : 'Paused'}
                  </strong>
                  <h2>{desk.brand}</h2>
                  <QR download value={link} />
                  <small>{link}</small>
                  <Copy value={link} label="Copy website link" />
                  {desk.site.live && (
                    <>
                      <a href={link} target="_blank" rel="noreferrer">
                        Preview website <Icon name="externalLink" />
                      </a>
                      <a
                        href={
                          'https://wa.me/?text=' +
                          encodeURIComponent(
                            desk.brand + ' • Book your car ' + link,
                          )
                        }
                      >
                        Share on WhatsApp
                      </a>
                      <button disabled={busy} onClick={() => run('pause')}>
                        Pause new requests
                      </button>
                    </>
                  )}
                </aside>
                <article>
                  <h2>My booking website</h2>
                  <label>
                    Business logo · optional
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          wait(true);
                          try {
                            L(await compress(f, 230));
                          } catch {
                            fail('Use a JPG or PNG logo');
                          } finally {
                            wait(false);
                          }
                        }
                      }}
                    />
                  </label>
                  {logo && (
                    <>
                      <img src={logo} width="80" alt="Logo preview" />
                      <button onClick={() => L(undefined)}>Remove logo</button>
                    </>
                  )}
                  <p>
                    {desk.phone} · {desk.upi || 'Add merchant UPI in Profile'}
                  </p>
                  <small>
                    Publishing shares your business name, contact, routes,
                    selected car names, rates and payment ID. Verify your bank
                    payee before sharing.
                  </small>
                  <strong>
                    <Icon name="car" /> Cars & prices
                  </strong>
                  {!desk.fleet.length && (
                    <p>Add a vehicle with a positive per-km rate.</p>
                  )}
                  {desk.fleet.map((v) => (
                    <label key={v.id} className="cxCheck">
                      <input
                        type="checkbox"
                        disabled={!v.rate}
                        checked={cars.includes(v.id)}
                        onChange={(e) =>
                          C(
                            e.target.checked
                              ? [...cars, v.id]
                              : cars.filter((x) => x !== v.id),
                          )
                        }
                      />
                      {v.name} · {money(v.base)} base + {money(v.rate)}/km
                    </label>
                  ))}
                  <small>
                    Edit rates in Vehicles. Base is charged once per trip. Both
                    directions use the same per-km rate.
                  </small>
                  <strong>
                    <Icon name="route" /> Routes · one-way distance
                  </strong>
                  {routes.map((route, i) => (
                    <div key={i} className="cxRoute">
                      {(['from', 'to', 'km'] as const).map((k) => (
                        <label key={k}>
                          {k === 'km' ? 'KM' : k === 'from' ? 'From' : 'To'}
                          <input
                            type={k === 'km' ? 'number' : 'text'}
                            step={k === 'km' ? 0.1 : undefined}
                            value={route[k] || ''}
                            onChange={(e) =>
                              edit(
                                routes.map((r, j) =>
                                  i !== j
                                    ? r
                                    : {
                                        ...r,
                                        [k]:
                                          k === 'km'
                                            ? Number(e.target.value)
                                            : e.target.value,
                                      },
                                ),
                              )
                            }
                          />
                        </label>
                      ))}
                      <button
                        aria-label="Remove route"
                        onClick={() => edit(routes.filter((_, j) => j !== i))}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => edit([...routes, empty])}>
                    <Icon name="plus" />
                    Add route
                  </button>
                  <label>
                    Cancellation, extra charges & refunds
                    <textarea
                      maxLength={1200}
                      rows={4}
                      placeholder="Explain tolls, waiting, changes and refund rules."
                      value={terms}
                      onChange={(e) => T(e.target.value)}
                    />
                  </label>
                  <button
                    className="cxAction"
                    disabled={busy}
                    onClick={() => run('save', { cars, terms, routes, logo })}
                  >
                    Save & publish
                  </button>
                </article>
              </div>
            ) : (
              <>
                <button disabled={busy} onClick={() => run('list')}>
                  Refresh requests
                </button>
                {!rows.length && (
                  <article>
                    <Icon name="checkCircle" />
                    No requests here yet.
                  </article>
                )}
                <div className="cxCards">
                  {rows.map((r) => (
                    <Review
                      key={r.token + r.state}
                      {...{ r, busy, run }}
                      slug={desk.site.slug}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {busy && <p role="status">Updating…</p>}
        {notice && <strong role="status">{notice}</strong>}
        {error && (
          <div role="alert">
            {error}
            <button onClick={() => run('list')}>Refresh</button>
          </div>
        )}
      </div>
    </Page>
  );
}
function Review({
  r,
  busy,
  run,
  slug,
}: {
  r: Entry;
  busy: boolean;
  run: (op: string, args: object) => Promise<void>;
  slug: string;
}) {
  const [action, choose] = useState(''),
    [message, M] = useState(''),
    [refund, F] = useState(''),
    [proof, show] = useState(''),
    [credit, A] = useState(false),
    [matched, B] = useState(false);
  const url = track(slug, r.token);
  return (
    <article>
      <strong>
        <Icon name="clock" />
        {r.bookingStatus || r.state} · {money(r.quote.advance)} ·{' '}
        {r.token.slice(0, 8).toUpperCase()}
      </strong>
      <h2>{r.rider}</h2>
      <small>
        {date(r.submitted || r.created)} IST · {r.phone}
      </small>
      <Itinerary r={r} />
      <details>
        <summary>Fare & accepted terms</summary>
        <Breakdown q={r.quote} />
        <p>{r.quote.terms}</p>
      </details>
      {r.utr && (
        <>
          <strong>UTR {r.utr}</strong>
          <small>Payee · {r.quote.upi}</small>
          <Copy value={r.utr} label="Copy UTR" />
        </>
      )}
      {r.duplicate && (
        <p role="alert">
          Duplicate UTR claim. Check the actual payer and bank entry.
        </p>
      )}
      {r.message && (
        <p>
          {r.message} {r.refund_ref}
        </p>
      )}
      {r.hasProof && (
        <button
          onClick={() =>
            rpc<string>('owner', 'proof', { token: r.token })
              .then(show)
              .catch(() => show('error'))
          }
        >
          View proof
        </button>
      )}
      {proof === 'error' ? (
        <p>Refresh and try again.</p>
      ) : (
        proof && <img src={proof} alt="Customer payment proof" />
      )}
      <div className="cxPair">
        <a href={'tel:' + r.phone}>
          <Icon name="phone" />
          Call
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          href={
            'https://wa.me/91' +
            r.phone +
            '?text=' +
            encodeURIComponent(
              r.quote.brand +
                ' • ' +
                (r.number || 'Trip request') +
                ' · ' +
                (r.bookingStatus || r.state) +
                ' ' +
                url,
            )
          }
        >
          WhatsApp
        </a>
      </div>
      {r.booking ? (
        <>
          <a href={'/bookings/' + r.booking}>{r.number} · Open booking</a>
          {r.bookingStatus === 'confirmed' && (
            <a href={'/receipt/' + r.receipt}>Booking receipt</a>
          )}
        </>
      ) : (
        ['review', 'clarify', 'dispute'].includes(r.state) && (
          <>
            <small>
              Hold until {date(r.until_at)} IST · Expired holds require a fresh
              availability check.
            </small>
            <label>
              Decision
              <select
                value={action}
                onChange={(e) => {
                  choose(e.target.value);
                  A(false);
                  B(false);
                }}
              >
                <option value="">Choose an action</option>
                {r.state === 'review' && (
                  <option value="confirm">Verify & confirm</option>
                )}
                {r.utr && (
                  <>
                    <option value="clarify">Ask for corrected UTR</option>
                    <option value="dispute">Flag for follow-up</option>
                    <option value="refunded">Record completed refund</option>
                  </>
                )}
                <option value="declined">Decline · no credit received</option>
              </select>
            </label>
            {action && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(action, {
                    token: r.token,
                    utr: r.utr,
                    credit,
                    matched,
                    message,
                    refund,
                  });
                }}
              >
                {action === 'confirm' ? (
                  <>
                    <label className="cxCheck">
                      <input
                        type="checkbox"
                        required
                        checked={credit}
                        onChange={(e) => A(e.target.checked)}
                      />
                      I checked my bank and received {money(r.quote.advance)}.
                    </label>
                    <label className="cxCheck">
                      <input
                        required
                        type="checkbox"
                        checked={matched}
                        onChange={(e) => B(e.target.checked)}
                      />
                      UTR, payer and amount match this request.
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Message to customer · releases hold
                      <textarea
                        required
                        minLength={3}
                        maxLength={250}
                        value={message}
                        onChange={(e) => M(e.target.value)}
                      />
                    </label>
                    {action === 'refunded' && (
                      <label>
                        Refund UTR · transfer money separately
                        <input
                          required
                          pattern="[0-9]{12}"
                          value={refund}
                          onChange={(e) => F(e.target.value)}
                        />
                      </label>
                    )}
                  </>
                )}
                <button disabled={busy} className="cxAction">
                  {action === 'confirm'
                    ? 'Confirm & record advance'
                    : 'Save decision'}
                </button>
              </form>
            )}
          </>
        )
      )}
    </article>
  );
}
