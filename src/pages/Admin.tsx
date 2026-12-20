import './superadmin.css';
import {
  LayoutDashboard,
  UsersRound,
  Activity,
  SlidersHorizontal,
  ShieldCheck,
  UserRoundCheck,
  Clock3,
  UserRoundX,
  ChevronRight,
  RefreshCw,
  Megaphone,
  Inbox,
  Database,
  BellRing,
  CalendarDays,
  CalendarCheck,
  CarFront,
  Route,
  CircleCheck,
  CircleX,
  ReceiptText,
  Smartphone,
  ArrowUpRight,
  History,
  Settings2,
  Mail,
  LockKeyhole,
  LogOut,
  MonitorX,
  PencilLine,
  Eye,
  Ban,
  PauseCircle,
  Send,
  FileCheck2,
  Trash2,
  Globe,
  Save,
  ChartNoAxesCombined,
  Headphones,
  CheckCheck,
  ShieldAlert,
} from 'lucide-react';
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
const icons = [LayoutDashboard, UsersRound, Activity, SlidersHorizontal];
const actions: Record<string, typeof Activity> = {
  approved: UserRoundCheck,
  correction: PencilLine,
  grace: Clock3,
  readonly: Eye,
  rejected: CircleX,
  suspended: PauseCircle,
  blocked: Ban,
};
const metrics: Record<string, typeof Activity> = {
  Bookings: CalendarCheck,
  Running: Route,
  Completed: CircleCheck,
  Cancelled: CircleX,
  Today: CalendarDays,
  Vehicles: CarFront,
  Invoices: ReceiptText,
  Devices: Smartphone,
};
const labels: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  readonly: 'Read only',
  correction: 'Changes requested',
  grace: 'Grace period',
  suspended: 'Suspended',
  blocked: 'Blocked',
  rejected: 'Rejected',
};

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
        Feature restrictions
      </h2>
      <p>
        Tick a feature to prevent edits. Existing records stay visible. Platform
        rules override individual settings.
      </p>
      <div className="tiles51 sa-flags">
        {flags.map((f) => (
          <label key={f}>
            <input
              type="checkbox"
              checked={value.includes(f)}
              onChange={(e) =>
                on(
                  e.target.checked
                    ? [...value, f]
                    : value.filter((a) => a !== f),
                )
              }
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
  const [syncing, sync] = useState(false);
  async function load() {
    sync(true);
    fail('');
    try {
      const d = await portal<Model>('dashboard');
      set(d);
      edit(d.config);
      restrict(d.people.find((x) => x.id === id)?.disabled ?? []);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      sync(false);
    }
  }
  useEffect(() => {
    if (me.admin) void load();
  }, [me.admin]);
  if (!me.admin) return <Navigate replace to="/" />;
  const people = data?.people || [],
    person = people.find((x) => x.id === id);
  function list(state = '') {
    choose(state);
    search('');
    move(1);
  }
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
          people.find((p) => p.id === target)?.email ||
            (!target ? 'Platform-wide' : ''),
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
      !confirm(
        'Permanently clear the proof and supporting text for ' + p.email + '?',
      )
    )
      return;
    wait(true);
    try {
      const { error } = await supabase.storage
        .from('proof51')
        .remove([p.id + '/' + p.code]);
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
          <small>{p.city || p.email}</small>
        </span>
        <em data-state={p.state}>{labels[p.state] || p.state}</em>
        <ChevronRight size={16} />
      </button>
    );
  }
  const now = Date.now();
  const trend = Array.from(
    { length: 7 },
    (_, i) =>
      people.filter(
        (p) => Date.parse(p.created) <= now - ((6 - i) * period * 86400000) / 7,
      ).length,
  );
  const matches = people.filter(
    (p) =>
      (!filter || p.state === filter) &&
      [p.name, p.email, p.phone, p.business, p.city]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const points = trend
    .map((n, i) =>
      [4 + i * 32, 68 - (60 * n) / Math.max(people.length, 1)].join(','),
    )
    .join(' ');
  const activityList = data?.feed.filter((x) => !kind || x.kind === kind) || [];
  function event(x: Entry) {
    const owner = people.find((y) => y.id === x.who);
    return (
      <section key={x.id} className="box51 sa-log">
        <h2>
          {x.kind === 'support' ? <Headphones /> : <History />}
          {owner?.business || owner?.email || 'Platform'}
        </h2>
        <small>
          {date(x.at)} · {x.kind}
        </small>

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
            <Send size={16} /> Reply & close
          </button>
        ) : null}
      </section>
    );
  }
  return (
    <Page title="Super Admin" backTo="/more">
      <div className="desk51 sa">
        <aside>
          <div className="sa-head">
            <span>
              <ShieldCheck size={23} />
            </span>
            <div>
              <strong>Super Admin</strong>
              <Link to="/more">
                Business mode <ArrowUpRight size={14} />
              </Link>
            </div>
            <button
              disabled={busy || syncing}
              onClick={() => void load()}
              aria-label="Refresh"
              aria-busy={syncing}
            >
              <RefreshCw size={18} />
            </button>
          </div>
          <nav aria-label="Super Admin">
            {tabs.map((x, i) => {
              const Glyph = icons[i];
              return (
                <button
                  key={x}
                  disabled={busy}
                  aria-pressed={tab === i}
                  onClick={() => (i === 1 ? list() : move(i))}
                >
                  <Glyph size={19} />
                  {x}
                </button>
              );
            })}
          </nav>
        </aside>
        <div className="sa-main">
          {msg && <p role="alert">{msg}</p>}
          {!data || !config ? (
            msg ? (
              <button onClick={() => void load()}>Retry</button>
            ) : (
              <div className="sa-loading" role="status">
                Loading dashboard…
              </div>
            )
          ) : (
            <fieldset disabled={busy || syncing} key={tab + id}>
              {tab === 0 && (
                <>
                  <section className="hero51 sa-growth">
                    <div className="sa-line">
                      <h2>
                        <UsersRound size={19} />
                        Total users
                      </h2>
                      <div className="sa-period">
                        {[7, 30, 90].map((n) => (
                          <button
                            key={n}
                            aria-label={n + ' days'}
                            aria-pressed={period === n}
                            onClick={() => days(n)}
                          >
                            {n}D
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="sa-line">
                      <button className="sa-total" onClick={() => list()}>
                        <strong>
                          {people.length}
                          <ArrowUpRight size={20} />
                        </strong>
                        <small>
                          +
                          {
                            people.filter(
                              (p) =>
                                now - Date.parse(p.created) < period * 86400000,
                            ).length
                          }{' '}
                          in {period} days
                        </small>
                      </button>
                      <svg
                        key={period}
                        className="sa-chart"
                        viewBox="0 0 200 80"
                        role="img"
                        aria-label={
                          'Total accounts over time: ' + trend.join(', ')
                        }
                      >
                        <defs>
                          <linearGradient id="growth51" x2="0" y2="1">
                            <stop stopColor="#ffca66" stopOpacity=".42" />
                            <stop
                              offset="1"
                              stopColor="#ffca66"
                              stopOpacity="0"
                            />
                          </linearGradient>
                        </defs>
                        {[12, 39, 66].map((y) => (
                          <path
                            key={y}
                            d={'M4 ' + y + ' h192'}
                            stroke="#ffffff29"
                            strokeDasharray="3 5"
                          />
                        ))}
                        <polygon
                          points={'4,79 ' + points + ' 196,79'}
                          fill="url(#growth51)"
                        />
                        <polyline
                          points={points}
                          stroke="#ffcc72"
                          fill="none"
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                        <circle
                          cx="196"
                          cy={people.length ? 8 : 68}
                          r="4"
                          fill="#ffcf70"
                        />
                      </svg>
                    </div>
                    <footer>
                      {['approved', 'pending', 'suspended'].map((k, i) => {
                        const Glyph = [UserRoundCheck, Clock3, UserRoundX][i];
                        return (
                          <button key={k} onClick={() => list(k)}>
                            <strong>
                              <Glyph size={17} />
                              {count(k)}
                            </strong>
                            {labels[k]}
                          </button>
                        );
                      })}
                    </footer>
                  </section>
                  <div className="sa-quick">
                    <button onClick={() => list('pending')}>
                      <Clock3 />
                      {pending.length} pending
                    </button>
                    <button onClick={() => move(2)}>
                      <Inbox />
                      {data.tickets.length} {data.tickets.length === 1 ? 'ticket' : 'tickets'}
                    </button>
                    <button onClick={() => message()}>
                      <Megaphone />
                      Broadcast
                    </button>
                  </div>
                  <div className="sa-columns">
                    <div>
                      <section className="box51 sa-queue">
                        <div className="sa-line">
                          <h2>
                            <FileCheck2 />
                            Approvals
                          </h2>
                          <button onClick={() => list('pending')}>
                            View all <ChevronRight size={15} />
                          </button>
                        </div>
                        {pending.slice(0, 4).map(row)}
                        {!pending.length && (
                          <p className="sa-empty">
                            <CheckCheck />
                            All applications reviewed
                          </p>
                        )}
                      </section>
                      <section className="box51 sa-health">
                        <h2>
                          <Activity />
                          Platform status
                        </h2>
                        <p>
                          <Database />
                          Database
                          <b>
                            {data.databaseBytes != null
                              ? (data.databaseBytes / 1048576).toFixed(1) +
                                ' MB'
                              : 'Connected'}
                          </b>
                        </p>
                        <p>
                          <UsersRound />
                          Seen in 24 hours
                          <b>
                            {
                              people.filter(
                                (p) => now - Date.parse(p.last_seen) < 86400000,
                              ).length
                            }
                          </b>
                        </p>
                        <p>
                          <BellRing />
                          Last push accepted
                          <b>
                            {data.lastPush ? date(data.lastPush) : 'None yet'}
                          </b>
                        </p>
                        <p>
                          <History />
                          Reset reviews<b>{data.pendingReset}</b>
                        </p>
                        <p>
                          <CheckCheck />
                          Accounts reset<b>{data.resets}</b>
                        </p>
                      </section>
                    </div>
                    <section className="box51 sa-business">
                      <h2>
                        <ChartNoAxesCombined />
                        Business activity
                      </h2>
                      <div>
                        {Object.keys(metrics)
                          .concat(
                            Object.keys(data.stats).filter((k) => !metrics[k]),
                          )
                          .filter((k) => k in data.stats)
                          .map((k) => {
                            const Glyph = metrics[k] || Activity;
                            return (
                              <article key={k}>
                                <span>
                                  <Glyph size={19} />
                                </span>
                                <small>
                                  {k === 'Running'
                                    ? 'Active trips'
                                    : k === 'Today'
                                      ? 'Trips today'
                                      : k}
                                </small>
                                <b>{data.stats[k]}</b>
                              </article>
                            );
                          })}
                      </div>
                    </section>
                  </div>
                </>
              )}
              {tab === 1 &&
                (!person ? (
                  <>
                    <h2>
                      <UsersRound />
                      User directory · {matches.length}
                    </h2>
                    <div className="sa-search">
                      <input
                        type="search"
                        aria-label="Find users"
                        placeholder="Search users, phone or city"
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
                          .concat('pending', 'approved', 'suspended')
                          .filter((v, i, a) => a.indexOf(v) === i)
                          .map((x) => (
                            <option key={x} value={x}>
                              {labels[x] || x}
                            </option>
                          ))}
                      </select>
                    </div>
                    <section className="box51 sa-directory">
                      {matches.map(row)}
                      {!matches.length && (
                        <>
                          <p>No matching accounts.</p>
                          <button onClick={() => list()}>Clear filters</button>
                        </>
                      )}
                    </section>
                  </>
                ) : (
                  <>
                    <button onClick={() => move(1)}>
                      <Icon name="arrowLeft" />
                      All users
                    </button>
                    <div className="sa-profile">
                      <div>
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
                          <h2>
                            <UsersRound />
                            {person.name || 'Account details'}
                          </h2>
                          <p>Joined · {date(person.created)}</p>
                          <p>Last login · {date(person.login)}</p>
                          <p>Last seen · {date(person.last_seen)}</p>
                          <p>
                            Invoices · {person.invoices} / Payments ·{' '}
                            {person.payments}
                          </p>
                          <p>{person.note}</p>
                          {person.proof && (
                            <>
                              <h2>{person.kind}</h2>
                              <p>{person.proof}</p>
                              <p>
                                Photo code ·{' '}
                                {person.code.slice(0, 8).toUpperCase()}
                              </p>
                              <button onClick={() => void proof(person)}>
                                <FileCheck2 size={17} />
                                View private proof
                              </button>
                              {['approved', 'rejected'].includes(
                                person.state,
                              ) && (
                                <button onClick={() => void eraseProof(person)}>
                                  <Trash2 size={16} />
                                  Clear reviewed evidence
                                </button>
                              )}
                              {image && (
                                <img alt="Submitted evidence" src={image} />
                              )}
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
                              <button
                                onClick={() =>
                                  void save('remove_device', x.id, id)
                                }
                              >
                                Disconnect
                              </button>
                            )}
                          </section>
                        ))}
                      </div>
                      <div>
                        {' '}
                        {person.id === config.admin_id ? (
                          <p>Protected administrator</p>
                        ) : (
                          <>
                            <section className="box51">
                              <h2>
                                <ShieldCheck />
                                Account access
                              </h2>
                              <p>Changes apply only to this user.</p>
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
                                    className={
                                      v === 'approved'
                                        ? 'sa-approve'
                                        : [
                                              'rejected',
                                              'blocked',
                                              'suspended',
                                            ].includes(v)
                                          ? 'sa-danger'
                                          : ''
                                    }
                                    key={v}
                                    onClick={() => void save('status', v, id)}
                                  >
                                    {(() => {
                                      const Glyph = actions[v];
                                      return <Glyph size={17} />;
                                    })()}
                                    {label}
                                  </button>
                                ))}
                                <button onClick={() => message(id)}>
                                  <Mail size={17} />
                                  Notify
                                </button>
                                <button
                                  onClick={() =>
                                    void save('logout', 'Require sign-in', id)
                                  }
                                >
                                  <LogOut size={17} />
                                  Force sign-in
                                </button>
                                <button
                                  onClick={() =>
                                    void save(
                                      'devices',
                                      'Remove push devices',
                                      id,
                                    )
                                  }
                                >
                                  <MonitorX size={17} />
                                  Clear devices
                                </button>
                              </div>
                            </section>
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
                              <h2>
                                <Settings2 />
                                Account limits
                              </h2>
                              <p>
                                0 means unlimited. Counts include archived
                                records.
                              </p>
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
                                  void save('features', 'Update access', id, {
                                    disabled: features,
                                  })
                                }
                              >
                                <LockKeyhole size={17} />
                                Save access
                              </button>
                            </section>
                          </>
                        )}
                      </div>
                    </div>
                    {data.feed
                      .filter((x) => x.who === id)
                      .slice(0, 12)
                      .map(event)}
                  </>
                ))}
              {tab === 2 && (
                <>
                  <h2>
                    <Headphones />
                    Support · {data.tickets.length} open
                  </h2>
                  {data.tickets.map(event)}
                  {!data.tickets.length && <p>No unresolved tickets.</p>}
                  <h2>
                    <Activity />
                    Recent activity
                  </h2>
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
                  {activityList.map(event)}
                  {!activityList.length && <p>No events yet</p>}
                </>
              )}
              {tab === 3 && (
                <>
                  <section className="box51">
                    <h2>
                      <Globe />
                      Platform settings
                    </h2>
                    <p>These settings affect all users.</p>
                    <label>
                      New accounts
                      <select
                        value={config.registration}
                        onChange={(e) =>
                          edit({ ...config, registration: e.target.value })
                        }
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
                        onChange={(e) =>
                          edit({ ...config, maintenance: e.target.checked })
                        }
                      />{' '}
                      <ShieldAlert size={18} />
                      Maintenance mode
                    </label>
                    <label>
                      Home banner
                      <textarea
                        maxLength={180}
                        value={config.banner || ''}
                        onChange={(e) =>
                          edit({ ...config, banner: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Minimum build (current 51, 0 disables)
                      <input
                        type="number"
                        min={0}
                        value={config.minimum}
                        onChange={(e) =>
                          edit({ ...config, minimum: Number(e.target.value) })
                        }
                      />
                    </label>
                    <Flags
                      value={config.disabled}
                      on={(disabled) => edit({ ...config, disabled })}
                    />
                    <button
                      className="gold51"
                      onClick={() =>
                        void save('settings', config.registration, undefined, {
                          ...config,
                        })
                      }
                    >
                      <Save size={18} />
                      Save platform settings
                    </button>
                  </section>
                  <button onClick={() => message()}>
                    <Megaphone size={18} />
                    Notify all users
                  </button>
                </>
              )}
            </fieldset>
          )}
        </div>
      </div>
    </Page>
  );
}
