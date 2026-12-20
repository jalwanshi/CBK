import { useState, useEffect } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { portal, useAccess, type Entry } from '../components/Access';
import { Icon } from '../components/Icon';
import { Page } from '../components/Page';
import { formatDateTimeIST as date } from '../lib/format';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';

type Person = {
  booking_limit?: number;
  vehicle_limit?: number;
  id: string;
  email: string;
  business: string;
  city: string;
  phone: string;
  name: string;
  state: string;
  kind: string;
  proof: string;
  code: string;
  note: string;
  deadline: string;
  created: string;
  login: string;
  last_seen: string;
  version: string;
  cars: number;
  bookings: number;
  payments: number;
  invoices: number;
  devices: number;
  disabled: string[];
  push?: { id: string; seen: string; ok: string; lang: string }[];
};
type Config = {
  admin_id: string;
  registration: string;
  maintenance: boolean;
  disabled: string[];
  banner: string;
  minimum: number;
};
type Model = {
  databaseBytes?: number;
  config: Config;
  people: Person[];
  stats: Record<string, number>;
  feed: Entry[];
  tickets: Entry[];
  lastPush: string;
  resets: number;
  pendingReset: number;
};
const tabs = ['Overview', 'Users', 'Activity', 'Controls'] as const;
const icons = ['barChart', 'users', 'bell', 'settings'] as const;
const flags = [
  'new_booking',
  'edit_booking',
  'vehicles',
  'customers',
  'payments',
  'expenses',
  'bills',
  'routes',
  'receipts',
  'delete',
  'reset',
];
function Flags({ value, on }: { value: string[]; on: (a: string[]) => void }) {
  return (
    <>
      <h2>
        <Icon name="shield" />
        Restrict features
      </h2>
      <p>
        Checked items block changes. Existing data stays visible. Global restrictions take priority.
      </p>
      <div className="tiles51">
        {flags.map((f) => (
          <label key={f}>
            <input
              type="checkbox"
              checked={value.includes(f)}
              onChange={(e) => on(e.target.checked ? [...value, f] : value.filter((a) => a !== f))}
            />
            {f.replace('_', ' ')}
          </label>
        ))}
      </div>
    </>
  );
}
export function Admin() {
  const { me, refresh } = useAccess();
  const [data, set] = useState<Model>(),
    [tab, go] = useState(0),
    [id, select] = useState(''),
    [q, search] = useState(''),
    [filter, choose] = useState(''),
    [msg, fail] = useState(''),
    [busy, wait] = useState(false),
    [image, show] = useState(''),
    [kind, activity] = useState(''),
    [period, days] = useState(30);
  const { showToast } = useToast();
  const [config, edit] = useState<Config>(),
    [features, restrict] = useState<string[]>([]);
  async function load() {
    fail('');
    try {
      const d = await portal<Model>('dashboard');
      set(d);
      edit(d.config);
      restrict(d.people.find((x) => x.id === id)?.disabled ?? []);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useEffect(() => {
    if (me.admin) void load();
  }, [me.admin]);
  if (!me.admin) return <Navigate replace to="/" />;
  const people = data?.people || [],
    person = people.find((x) => x.id === id);
  function move(i: number, p?: Person) {
    select(p?.id || '');
    restrict(p?.disabled || []);
    show('');
    go(i);
    fail('');
    document.querySelector('[data-page-content]')?.scrollTo(0, 0);
  }
  async function save(
    op: string,
    value: string,
    target?: string,
    args: Record<string, unknown> = {},
  ) {
    if (busy) return;
    const reason =
      op === 'status' && !['approved', 'grace'].includes(value)
        ? prompt('Reason visible to this user')?.trim()
        : '';
    if (
      reason === undefined ||
      !confirm(
        [
          op.toUpperCase(),
          value,
          people.find((p) => p.id === target)?.email || (!target ? 'Platform-wide' : ''),
        ].join(' · ') + '?',
      )
    )
      return;
    wait(true);
    fail('');
    try {
      await portal(op, { id: target, value, reason, ...args });
      await load();
      await refresh();
      showToast({ message: 'Saved', tone: 'info' });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function message(target?: string) {
    const text = prompt('Send an announcement (3–350 characters)');
    if (text) void save('notice', text, target);
  }
  async function eraseProof(p: Person) {
    if (
      !supabase ||
      busy ||
      !confirm('Permanently clear the proof and supporting text for ' + p.email + '?')
    )
      return;
    wait(true);
    try {
      const { error } = await supabase.storage.from('proof51').remove([p.id + '/' + p.code]);
      if (error) throw error;
      await portal('erase_proof', { id: p.id });
      show('');
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function proof(p: Person) {
    if (!supabase) return;
    const { data, error } = await supabase.storage
      .from('proof51')
      .createSignedUrl(p.id + '/' + p.code, 60);
    if (error) {
      fail('Proof not available');
      return;
    }
    show(data.signedUrl);
  }
  const count = (k: string) => people.filter((x) => x.state === k).length;
  const pending = people.filter((p) => p.state === 'pending');
  function row(p: Person) {
    const name = p.business || p.name || p.email || 'New user';
    return (
      <button key={p.id} className="person51" onClick={() => move(1, p)}>
        <i>{name.slice(0, 2).toUpperCase()}</i>
        <span>
          <b>{name}</b>
          <small>
            {p.city || p.email} · {p.state}
          </small>
        </span>
        <Icon name="chevronRight" />
      </button>
    );
  }
  const now = Date.now();
  const trend = Array.from(
    { length: 7 },
    (_, i) =>
      people.filter((p) => Date.parse(p.created) <= now - ((6 - i) * period * 86400000) / 7).length,
  );
  function event(x: Entry) {
    const owner = people.find((y) => y.id === x.who);
    return (
      <section key={x.id} className="box51">
        <small>
          {date(x.at)} · {x.kind}
        </small>
        <b>{owner?.business || owner?.email || 'Platform'}</b>
        <p>{x.body}</p>
        {x.reply ? (
          <b>{x.reply}</b>
        ) : x.kind === 'support' ? (
          <button
            onClick={() => {
              const txt = prompt('Reply and close ticket');
              if (txt) void save('reply', txt, x.id);
            }}
          >
            Reply
          </button>
        ) : null}
      </section>
    );
  }
  return (
    <Page title="Super Admin" backTo="/more">
      <div className="desk51">
        <div className="row51">
          <Link to="/more">
            <Icon name="arrowLeft" />
            Business mode
          </Link>
          <button onClick={() => void load()} aria-label="Refresh">
            <Icon name="refresh" />
          </button>
        </div>
        <nav>
          {tabs.map((x, i) => (
            <button key={x} aria-pressed={tab === i} onClick={() => move(i)}>
              <Icon name={icons[i]} />
              {x}
            </button>
          ))}
        </nav>
        {msg && <p role="alert">{msg}</p>}
        {!data || !config ? (
          <p>{msg ? 'Refresh to retry' : 'Loading overview…'}</p>
        ) : (
          <fieldset disabled={busy} key={tab + id}>
            {tab === 0 && (
              <>
                <h1>Admin overview</h1>
                <section className="hero51">
                  <div className="row51">
                    <div>
                      Total users<h1>{people.length}</h1>
                      <small>
                        +
                        {
                          people.filter((p) => now - Date.parse(p.created) < period * 86400000)
                            .length
                        }{' '}
                        in {period} days
                      </small>
                    </div>
                    <svg
                      width="126"
                      height="65"
                      viewBox="0 0 126 65"
                      aria-label="Registered accounts trend"
                    >
                      <polyline
                        points={trend
                          .map((n, i) =>
                            [i * 20 + 3, 60 - (54 * n) / Math.max(people.length, 1)].join(','),
                          )
                          .join(' ')}
                        stroke="var(--accent)"
                        fill="none"
                        strokeWidth="3"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <footer>
                    {['approved', 'pending', 'suspended'].map((s) => (
                      <div key={s}>
                        {s}
                        <strong>{count(s)}</strong>
                      </div>
                    ))}
                  </footer>
                </section>
                <div className="row51">
                  {[7, 30, 90].map((n) => (
                    <button key={n} aria-pressed={period === n} onClick={() => days(n)}>
                      {n} days
                    </button>
                  ))}
                </div>
                <h2>
                  <Icon name="hourglass" />
                  Pending approvals · {pending.length}
                </h2>
                {pending.slice(0, 4).map(row)}
                {!pending.length && <p>No outstanding reviews.</p>}
                <div className="tiles51">
                  <button
                    onClick={() => {
                      choose('pending');
                      search('');
                      move(1);
                    }}
                  >
                    <Icon name="users" />
                    Review all
                  </button>
                  <button onClick={() => message()}>
                    <Icon name="bell" />
                    Broadcast
                  </button>
                </div>
                <h2>Business activity</h2>
                <div className="tiles51">
                  {Object.entries(data.stats).map(([k, v]) => (
                    <section className="box51" key={k}>
                      <small>{k}</small>
                      <h1>{v}</h1>
                    </section>
                  ))}
                </div>
                <section className="box51">
                  <h2>
                    <Icon name="checkCircle" />
                    Database connected
                  </h2>
                  {data.databaseBytes && (
                    <p>Database · {(data.databaseBytes / 1048576).toFixed(1)} MB</p>
                  )}
                  <p>Last accepted push · {date(data.lastPush)}</p>
                  <p>
                    Seen in 24 hours ·{' '}
                    {people.filter((p) => now - Date.parse(p.last_seen) < 86400000).length}
                  </p>
                  <p>Open tickets · {data.tickets.length}</p>
                  <p>
                    Reset reviews · {data.pendingReset} / Accounts reset · {data.resets}
                  </p>
                </section>
              </>
            )}
            {tab === 1 &&
              (!person ? (
                <>
                  <input
                    type="search"
                    placeholder="Name, email, business or phone"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Status"
                    value={filter}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">All accounts</option>
                    {Array.from(new Set(people.map((p) => p.state)))
                      .concat('pending')
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                  </select>
                  {people
                    .filter(
                      (p) =>
                        (!filter || p.state === filter) &&
                        [p.name, p.email, p.phone, p.business]
                          .join(' ')
                          .toLowerCase()
                          .includes(q.toLowerCase()),
                    )
                    .map(row)}
                </>
              ) : (
                <>
                  <button onClick={() => move(1)}>
                    <Icon name="arrowLeft" />
                    All users
                  </button>
                  <section className="hero51">
                    <small>
                      {person.state} · v{person.version || '—'}
                    </small>
                    <h2>{person.business || person.name}</h2>
                    <p>{person.email}</p>
                    <p>
                      {person.phone} · {person.city}
                    </p>
                    <footer>
                      <div>
                        Trips<strong>{person.bookings}</strong>
                      </div>
                      <div>
                        Cars<strong>{person.cars}</strong>
                      </div>
                      <div>
                        Devices<strong>{person.devices}</strong>
                      </div>
                    </footer>
                  </section>
                  <section className="box51">
                    <strong>{person.name}</strong>
                    <p>Joined · {date(person.created)}</p>
                    <p>Last login · {date(person.login)}</p>
                    <p>Last seen · {date(person.last_seen)}</p>
                    <p>
                      Invoices · {person.invoices} / Payments · {person.payments}
                    </p>
                    <p>{person.note}</p>
                    {person.proof && (
                      <>
                        <h2>{person.kind}</h2>
                        <p>{person.proof}</p>
                        <p>Photo code · {person.code.slice(0, 8).toUpperCase()}</p>
                        <button onClick={() => void proof(person)}>View private proof</button>
                        {['approved', 'rejected'].includes(person.state) && (
                          <button onClick={() => void eraseProof(person)}>
                            Clear reviewed evidence
                          </button>
                        )}
                        {image && <img alt="Submitted evidence" src={image} />}
                      </>
                    )}
                  </section>
                  {person.push?.map((x, i) => (
                    <section className="box51" key={x.id}>
                      <h2>
                        <Icon name="monitor" />
                        Push device {i + 1} · {x.lang}
                      </h2>
                      <p>Sync · {date(x.seen)}</p>
                      <p>Accepted · {date(x.ok)}</p>
                      {person.id !== config.admin_id && (
                        <button onClick={() => void save('remove_device', x.id, id)}>
                          Disconnect
                        </button>
                      )}
                    </section>
                  ))}
                  {person.id === config.admin_id ? (
                    <p>Protected administrator</p>
                  ) : (
                    <>
                      <div className="tiles51">
                        {Object.entries({
                          approved: 'Approve',
                          correction: 'Ask for changes',
                          grace: 'Allow 7 days',
                          readonly: 'Read only',
                          rejected: 'Reject',
                          suspended: 'Suspend',
                          blocked: 'Block',
                        }).map(([v, label]) => (
                          <button
                            className={v === 'approved' ? 'gold51' : ''}
                            key={v}
                            onClick={() => void save('status', v, id)}
                          >
                            {label}
                          </button>
                        ))}
                        <button onClick={() => message(id)}>Notify</button>
                        <button onClick={() => void save('logout', 'Require sign-in', id)}>
                          Force sign-in
                        </button>
                        <button onClick={() => void save('devices', 'Remove push devices', id)}>
                          Clear devices
                        </button>
                      </div>
                      <form
                        className="box51"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          void save('limits', 'Save limits', id, {
                            cars: Number(f.get('cars')),
                            trips: Number(f.get('trips')),
                          });
                        }}
                      >
                        <h2>Account limits</h2>
                        <p>0 means unlimited. Counts include archived records.</p>
                        <label>
                          Vehicles
                          <input
                            type="number"
                            required
                            min="0"
                            max="1000000"
                            name="cars"
                            defaultValue={person.vehicle_limit || 0}
                          />
                        </label>
                        <label>
                          Total bookings
                          <input
                            type="number"
                            required
                            min="0"
                            max="1000000"
                            name="trips"
                            defaultValue={person.booking_limit || 0}
                          />
                        </label>
                        <button>Save limits</button>
                      </form>
                      <section className="box51">
                        <Flags value={features} on={restrict} />
                        <button
                          className="gold51"
                          onClick={() =>
                            void save('features', 'Update access', id, { disabled: features })
                          }
                        >
                          Save access
                        </button>
                      </section>
                    </>
                  )}
                  {data.feed
                    .filter((x) => x.who === id)
                    .slice(0, 12)
                    .map(event)}
                </>
              ))}
            {tab === 2 && (
              <>
                <h2>Support · {data.tickets.length} open</h2>
                {data.tickets.map(event)}
                <h2>Recent activity</h2>
                <select
                  value={kind}
                  aria-label="Event type"
                  onChange={(e) => activity(e.target.value)}
                >
                  <option value="">All events</option>
                  {[
                    'activity',
                    'security',
                    'admin',
                    'application',
                    'notice',
                    'error',
                    'support',
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {data.feed.filter((x) => !kind || x.kind === kind).map(event)}
                {!data.feed.length && <p>No events yet</p>}
              </>
            )}
            {tab === 3 && (
              <>
                <section className="box51">
                  <h2>Global controls</h2>
                  <label>
                    New accounts
                    <select
                      value={config.registration}
                      onChange={(e) => edit({ ...config, registration: e.target.value })}
                    >
                      {['Manual', 'Automatic', 'Closed'].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={config.maintenance}
                      onChange={(e) => edit({ ...config, maintenance: e.target.checked })}
                    />{' '}
                    Maintenance mode
                  </label>
                  <label>
                    Home banner
                    <textarea
                      maxLength={180}
                      value={config.banner || ''}
                      onChange={(e) => edit({ ...config, banner: e.target.value })}
                    />
                  </label>
                  <label>
                    Minimum build (current 51, 0 disables)
                    <input
                      type="number"
                      min={0}
                      value={config.minimum}
                      onChange={(e) => edit({ ...config, minimum: Number(e.target.value) })}
                    />
                  </label>
                  <Flags value={config.disabled} on={(disabled) => edit({ ...config, disabled })} />
                  <button
                    className="gold51"
                    onClick={() =>
                      void save('settings', config.registration, undefined, { ...config })
                    }
                  >
                    Save platform settings
                  </button>
                </section>
                <button onClick={() => message()}>Notify all users</button>
              </>
            )}
          </fieldset>
        )}
      </div>
    </Page>
  );
}
