import { DeskBox, Timeline, deskRPC } from '../components/AdminDesk';
import './superadmin.css';
import './userDirectory.css';
import { Search, MapPin } from 'lucide-react';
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
  StickyNote,
  FileCheck2,
  Trash2,
  Globe,
  Save,
  ChartNoAxesCombined,
  ShieldAlert as Emergency,
  CheckCheck,
  ShieldAlert,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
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
  removed: string[];
  stats: Record<string, number>;
  feed: Entry[];
  tickets: Entry[];
  lastPush: string;
  resets: number;
  pendingReset: number;
};
const tabs = ['Overview', 'Users', 'Activity', 'Controls'] as const;
const icons = [LayoutDashboard, UsersRound, Activity, SlidersHorizontal];
async function directory(op: string, args: Record<string, unknown> = {}) {
  if (!supabase || !navigator.onLine) throw Error('Internet required');
  const { data, error } = await supabase.rpc('admin_directory_v52', {
    op,
    args,
  });
  if (error)
    throw Error(
      error.code === 'PGRST202'
        ? 'Run 011_admin_directory.sql in Supabase first.'
        : error.message,
    );
  return data;
}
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
  deleted: 'Deleted users',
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
  const [box, ask] = useState<Parameters<typeof DeskBox>[0]['request']>();
  const [sort, order] = useState('recent');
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
      const d: Model = await directory('dashboard');
      if (!d?.people) throw Error('Please sign in again');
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
  const deletedIds = new Set(data?.removed || []),
    deleted = (data?.people || []).filter((p) => deletedIds.has(p.id)),
    people = (data?.people || []).filter((p) => !deletedIds.has(p.id)),
    person = people.find((x) => x.id === id);
  function list(state = '') {
    choose(state);
    search('');
    move(1);
  }
  function move(i: number, p?: Person) {
    activity('');
    select(p?.id || '');
    restrict(p?.disabled || []);
    show('');
    go(i);
    fail('');
    document.querySelector('[data-page-content]')?.scrollTo(0, 0);
  }
  function save(
    op: string,
    value: string,
    target?: string,
    args: Record<string, unknown> = {},
  ) {
    const title: Record<string, string> = {
      settings: 'Update platform settings',
      devices: 'Clear all push devices',
      logout: 'Require a new sign-in',
      remove_device: 'Disconnect device',
      limits: 'Update account limits',
      features: 'Save restrictions',
    };
    const scope = target
      ? people.find((p) => p.id === target)?.email || target
      : 'All accounts';
    const detail =
      op === 'settings'
        ? value +
          ' registration · Maintenance ' +
          (args.maintenance ? 'on' : 'off') +
          ' · Minimum build ' +
          args.minimum
        : op === 'limits'
          ? args.cars +
            ' vehicles · ' +
            args.trips +
            ' bookings (0 = unlimited)'
          : op === 'features'
            ? (args.disabled as string[]).join(', ') ||
              'No individual restrictions'
            : op === 'logout'
              ? 'Existing sessions will sign out on the next check. Push devices will be cleared.'
              : 'Push reminders will stop on the affected devices.';
    ask({
      title: title[op] || 'Confirm changes',
      action: 'Confirm',
      detail: scope + ' · ' + detail,
      danger: ['logout', 'remove_device', 'devices'].includes(op),
      run: async () => {
        const result = await portal(op, { id: target, value, ...args });
        if (result !== true) throw Error('Sign in again');
        await load();
        await refresh();
        showToast({ message: 'Saved', tone: 'info' });
      },
    });
  }
  function message(target?: string) {
    ask({
      title: target ? 'Notify account' : 'Broadcast message',
      detail: target
        ? people.find((p) => p.id === target)?.email || target
        : 'This message goes to all users and may appear on lock screens.',
      input: 'Message',
      max: 350,
      action: target ? 'Send' : 'Send to all',
      phrase: target ? undefined : 'SEND',
      run: async (value) => {
        if ((await portal('notice', { id: target, value })) !== true)
          throw Error('Please sign in again');
        await load();
        showToast({ message: 'Announcement saved', tone: 'info' });
      },
    });
  }
  function eraseProof(p: Person) {
    ask({
      title: 'Remove private proof?',
      detail:
        'Permanently remove the photo and proof details for ' + p.email + '.',
      action: 'Remove proof',
      danger: true,
      run: async () => {
        if (!supabase) throw Error('Not connected');
        const { error } = await supabase.storage
          .from('proof51')
          .remove([p.id + '/' + p.code]);
        if (error) throw error;
        await portal('erase_proof', { id: p.id });
        show('');
        await load();
      },
    });
  }
  function special(p: Person, freeze = false) {
    ask({
      title: freeze ? 'Emergency freeze' : 'Private admin note',
      detail:
        p.email +
        ' · ' +
        (freeze
          ? 'Suspend access, clear push devices and require sign-in at the next check. Business records stay intact.'
          : 'Visible only in the Super Admin activity log. Do not include passwords or PINs.'),
      action: freeze ? 'Freeze account' : 'Save note',
      danger: freeze,
      phrase: freeze ? 'FREEZE' : undefined,
      input: freeze ? 'Reason visible to the user' : 'Note',
      run: async (text) => {
        await deskRPC(freeze ? 'freeze' : 'note', {
          target: p.id,
          expected: p.state,
          text,
          confirmation: freeze ? 'FREEZE' : undefined,
        });
        await load();
        showToast({
          message: freeze ? 'Account suspended' : 'Private note saved',
          tone: 'info',
        });
      },
    });
  }
  function reply(x: Entry) {
    ask({
      title: 'Reply and resolve',
      detail:
        (data?.people.find((p) => p.id === x.who)?.email || 'Support') +
        ' · ' +
        x.body,
      action: 'Send & close',
      input: 'Your reply',
      max: 500,
      run: async (text) => {
        await deskRPC('reply', { target: x.id, text });
        await load();
        showToast({ message: 'Ticket resolved', tone: 'info' });
      },
    });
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
  const matches =
    filter === 'deleted'
      ? deleted.filter((p) =>
          [p.email, p.name, p.business, p.phone, p.city]
            .join(' ')
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
        )
      : people.filter(
          (p) =>
            (!filter || p.state === filter) &&
            [p.name, p.email, p.phone, p.business, p.city]
              .join(' ')
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
        );
  const ordered = matches
    .slice()
    .sort((a, b) =>
      sort === 'name'
        ? (a.business || a.name || a.email || '').localeCompare(
            b.business || b.name || b.email || '',
          )
        : sort === 'trips'
          ? b.bookings - a.bookings
          : sort === 'seen'
            ? (Date.parse(b.last_seen) || 0) - (Date.parse(a.last_seen) || 0)
            : (Date.parse(b.created) || 0) - (Date.parse(a.created) || 0),
    );
  const points = trend
    .map((n, i) =>
      [4 + i * 32, 68 - (60 * n) / Math.max(people.length, 1)].join(','),
    )
    .join(' ');
  const timeline = (target?: string) => (
    <Timeline
      key={(target || 'all') + kind}
      target={target}
      revision={data}
      initial={kind}
      people={data?.people || []}
      reply={reply}
      visit={(uid) => {
        const p = people.find((x) => x.id === uid);
        if (p) move(1, p);
        else list('deleted');
      }}
    />
  );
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
          <div className="db-rail">
            <small>WORK QUEUE</small>
            <button onClick={() => list('pending')}>
              <Clock3 size={16} />
              Approvals<b>{pending.length}</b>
            </button>
            <button
              onClick={() => {
                move(2);
                activity('open');
              }}
            >
              <Inbox size={16} />
              Open tickets<b>{data?.tickets.length || 0}</b>
            </button>
            <button onClick={() => list('deleted')}>
              <Trash2 size={16} />
              Deleted<b>{deleted.length}</b>
            </button>
          </div>
        </aside>
        <div className="sa-main">
          <div className="db-bar">
            <div>
              <small>SAFARBOOK / ADMIN</small>
              <h1>{person?.business || person?.email || tabs[tab]}</h1>
            </div>
            <button disabled={!data || busy} onClick={() => message()}>
              <Megaphone size={17} />
              Broadcast
            </button>
          </div>
          {box && <DeskBox request={box} close={() => ask(undefined)} />}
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
            <fieldset disabled={syncing || busy} key={tab + id}>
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
                    <button
                      onClick={() => {
                        move(2);
                        activity('open');
                      }}
                    >
                      <Inbox />
                      {data.tickets.length}{' '}
                      {data.tickets.length === 1 ? 'ticket' : 'tickets'}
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
                  <section className="ud">
                    <div className="ud-stats">
                      {[
                        {
                          key: '',
                          label: 'All users',
                          amount: people.length,
                          glyph: UsersRound,
                        },
                        {
                          key: 'approved',
                          label: 'Approved',
                          amount: count('approved'),
                          glyph: UserRoundCheck,
                        },
                        {
                          key: 'pending',
                          label: 'Pending',
                          amount: pending.length,
                          glyph: Clock3,
                        },
                        {
                          key: 'deleted',
                          label: 'Deleted',
                          amount: deleted.length,
                          glyph: Trash2,
                        },
                      ].map(({ key, label, amount, glyph: Glyph }) => (
                        <button
                          key={key}
                          aria-pressed={filter === key}
                          onClick={() => list(key)}
                        >
                          <i>
                            <Glyph size={19} />
                          </i>
                          <span>
                            {label}
                            <b>{amount}</b>
                          </span>
                        </button>
                      ))}
                    </div>
                    <section className="ud-panel">
                      <header>
                        <h2>
                          <UsersRound />
                          {filter === 'deleted'
                            ? 'Deleted users'
                            : 'User directory'}
                          <span aria-live="polite">{matches.length}</span>
                        </h2>
                        <select
                          aria-label="Sort accounts"
                          value={sort}
                          onChange={(e) => order(e.target.value)}
                        >
                          <option value="recent">Newest first</option>
                          <option value="name">Name A–Z</option>
                          <option value="seen">Last active</option>
                          <option value="trips">Most bookings</option>
                        </select>
                      </header>
                      <div className="ud-tools">
                        <label>
                          <Search size={17} />
                          <input
                            type="search"
                            aria-label="Find users"
                            placeholder="Search name, email, phone or city"
                            value={q}
                            onChange={(e) => search(e.target.value)}
                          />
                        </label>
                        <select
                          aria-label="Status"
                          value={filter}
                          onChange={(e) => choose(e.target.value)}
                        >
                          <option value="">All statuses</option>
                          {Array.from(
                            new Set([
                              ...people.map((p) => p.state),
                              'approved',
                              'pending',
                              'suspended',
                              'blocked',
                              'deleted',
                            ]),
                          ).map((k) => (
                            <option key={k} value={k}>
                              {labels[k] || k}
                            </option>
                          ))}
                        </select>
                      </div>
                      {filter !== 'deleted' && matches.length > 0 && (
                        <div className="ud-grid ud-heading" aria-hidden="true">
                          <span>Business / owner</span>
                          <span>Location</span>
                          <span>Usage</span>
                          <span>Last seen · IST</span>
                          <span>Status</span>
                          <span />
                        </div>
                      )}
                      {ordered.map((p) => {
                        const name =
                          p.business || p.name || p.email || 'New user';
                        const initials = name
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join('')
                          .toUpperCase();
                        const seen = date(p.last_seen).split(', ');
                        const identity = (
                          <span className="ud-identity">
                            <i>{initials}</i>
                            <span>
                              <b>{name}</b>
                              <small>
                                {p.name && p.business
                                  ? p.name
                                  : p.email || 'Profile incomplete'}
                              </small>
                            </span>
                          </span>
                        );
                        if (filter === 'deleted')
                          return (
                            <div className="ud-deleted" key={p.id}>
                              {identity}
                              <button
                                onClick={() =>
                                  ask({
                                    title: 'Restore user?',
                                    detail:
                                      (p.email || p.id) +
                                      ' will return to the blocked list. Review and approve separately to enable access.',
                                    action: 'Restore',
                                    run: async () => {
                                      await directory('restore', { id: p.id });
                                      await load();
                                      list('blocked');
                                    },
                                  })
                                }
                              >
                                <RefreshCw size={16} />
                                Restore to blocked list
                              </button>
                            </div>
                          );
                        return (
                          <button
                            key={p.id}
                            className="ud-grid ud-row"
                            onClick={() => move(1, p)}
                          >
                            {identity}
                            <span className="ud-city">
                              <MapPin size={14} />
                              {p.city || 'Not provided'}
                            </span>
                            <span className="ud-use">
                              <span>
                                <CalendarCheck size={14} />
                                {p.bookings} bookings
                              </span>
                              <small>
                                <CarFront size={14} />
                                {p.cars} vehicles
                              </small>
                            </span>
                            <span className="ud-seen">
                              <span>Last seen </span>
                              {seen[0]}
                              <small>{seen[1]}</small>
                            </span>
                            <span className="ud-state" data-status={p.state}>
                              {labels[p.state] || p.state}
                            </span>
                            <ChevronRight size={17} />
                          </button>
                        );
                      })}
                      {!matches.length && (
                        <div className="ud-blank">
                          <Search />
                          <b>
                            {filter === 'deleted' && !q
                              ? 'No deleted users'
                              : 'No matching accounts'}
                          </b>
                          <button onClick={() => list()}>Show all users</button>
                        </div>
                      )}
                    </section>
                  </section>
                ) : (
                  <>
                    <button onClick={() => move(1)}>
                      <Icon name="arrowLeft" />
                      Back to directory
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
                            <section className="box51 db-power">
                              <h2>
                                <ShieldCheck />
                                God Mode
                              </h2>
                              <p>Super Admin only · {person.email}</p>
                              <button onClick={() => special(person)}>
                                <StickyNote size={17} />
                                Private note
                              </button>
                              {!['blocked', 'suspended'].includes(
                                person.state,
                              ) && (
                                <button onClick={() => special(person, true)}>
                                  <Emergency size={17} />
                                  Emergency freeze
                                </button>
                              )}
                            </section>
                            <AccessActions
                              key={person.id + person.state}
                              person={person}
                              message={() => message(id)}
                              other={(op, value) => void save(op, value, id)}
                              execute={async (d, reason, confirmation) => {
                                wait(true);
                                try {
                                  const removing = d.value === 'delete';
                                  const result = await directory(
                                    removing ? 'delete' : 'status',
                                    {
                                      id: person.id,
                                      value: d.value,
                                      expected: person.state,
                                      reason,
                                      confirmation,
                                    },
                                  );
                                  if (result !== true)
                                    throw Error('Refresh and sign in again');
                                  if (removing) list('deleted');
                                  await load();
                                  showToast({
                                    message: removing
                                      ? 'Moved to Deleted users'
                                      : 'Account updated',
                                    tone: 'info',
                                  });
                                } finally {
                                  wait(false);
                                }
                              }}
                            />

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
                    {timeline(person.id)}
                  </>
                ))}
              {tab === 2 && timeline()}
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
type Decision = {
  value: string;
  title: string;
  hint: string;
  style: string;
  icon: typeof Activity;
};
function AccessActions({
  person: p,
  execute,
  message,
  other,
}: {
  person: Person;
  execute: (d: Decision, reason: string, confirmation: string) => Promise<void>;
  message: () => void;
  other: (op: string, value: string) => void;
}) {
  const [selected, pick] = useState<Decision>(),
    [reason, write] = useState(''),
    [typed, type] = useState(''),
    [saving, wait] = useState(false),
    [problem, error] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const locked = ['blocked', 'suspended'].includes(p.state);
  const accepted = ['approved', 'grace', 'readonly'].includes(p.state);
  const choices: Decision[] = [
    {
      value: 'approved',
      title:
        p.state === 'blocked'
          ? 'Unblock & approve'
          : locked
            ? 'Resume & approve'
            : p.state === 'pending'
              ? 'Accept & approve'
              : 'Approve',
      hint: 'Allow business access. Saved limits still apply.',
      style: 'ok',
      icon: UserRoundCheck,
    },
    {
      value: 'correction',
      title: 'Ask for changes',
      hint: 'Request new details and proof.',
      style: 'blue',
      icon: PencilLine,
    },
    {
      value: 'grace',
      title: 'Allow 7 days',
      hint: 'Temporary access, then read only.',
      style: 'gold',
      icon: Clock3,
    },
    {
      value: 'readonly',
      title: 'Read only',
      hint: 'View records and finish active trips.',
      style: 'blue',
      icon: Eye,
    },
    {
      value: 'rejected',
      title: accepted ? 'Disapprove' : 'Reject',
      hint: accepted
        ? 'Withdraw approval and stop business access.'
        : 'Decline this application. Show the reason to the user.',
      style: 'red',
      icon: CircleX,
    },
    {
      value: 'suspended',
      title: 'Suspend',
      hint: 'Pause access and remove push devices.',
      style: 'gold',
      icon: PauseCircle,
    },
    {
      value: 'blocked',
      title: 'Block',
      hint: 'Stop access and remove push devices.',
      style: 'red',
      icon: Ban,
    },
  ];
  function start(d: Decision) {
    pick(d);
    write('');
    type('');
    error('');
    dialog.current?.showModal();
  }
  function item(d: Decision) {
    const Glyph = d.icon;
    return (
      <button
        key={d.value}
        type="button"
        className={'ac-item ac-' + d.style}
        onClick={() => start(d)}
      >
        <i>
          <Glyph size={19} />
        </i>
        <span>
          {d.title}
          <small>{d.hint}</small>
        </span>
        <ChevronRight size={15} />
      </button>
    );
  }
  const available = choices.filter(
    (d) =>
      d.value !== p.state &&
      (!locked || d.value === 'approved' || d.value === 'blocked'),
  );
  const needsReason =
    selected && !['approved', 'grace', 'restore'].includes(selected.value);
  return (
    <section className="box51 ac-panel">
      <div className="ac-top">
        <ShieldCheck />
        <div>
          <h2>Account access</h2>
          <small>{p.email || p.name}</small>
        </div>
        <b>{labels[p.state] || p.state}</b>
      </div>
      <div className="ac-items">{available.map(item)}</div>
      <h3>Communication & devices</h3>
      <div className="ac-tools">
        <button onClick={message}>
          <Mail />
          Notify
        </button>
        <button onClick={() => other('logout', 'Require sign-in')}>
          <LogOut />
          Sign out user
        </button>
        <button onClick={() => other('devices', 'Remove push devices')}>
          <MonitorX />
          Clear devices
        </button>
      </div>
      <div className="ac-remove">
        {item({
          value: 'delete',
          title: 'Delete user',
          style: 'red',
          icon: Trash2,
          hint: 'Block access, end sessions on next check and clear push devices. Business data and login identity are retained. Restore from Deleted users.',
        })}
      </div>
      <dialog
        ref={dialog}
        className="ac-confirm"
        aria-labelledby="ac-title"
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        {selected && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (saving) return;
              wait(true);
              error('');
              try {
                await execute(selected, reason.trim(), typed.trim());
                dialog.current?.close();
              } catch (e) {
                error((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            <h2 id="ac-title">
              <selected.icon />
              {selected.title}?
            </h2>
            <b>
              {p.business || p.name} · {p.email || p.id}
            </b>
            <p>{selected.hint}</p>
            {needsReason && (
              <label>
                Reason shown to user
                <textarea
                  maxLength={240}
                  required
                  value={reason}
                  onChange={(e) => write(e.target.value)}
                  placeholder="Explain your decision"
                />
              </label>
            )}
            {selected.value === 'delete' && (
              <label>
                Type DELETE to confirm
                <input
                  required
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => type(e.target.value)}
                />
              </label>
            )}
            {problem && <p role="alert">{problem}</p>}
            <button
              disabled={
                saving ||
                (!!needsReason && reason.trim().length < 3) ||
                (selected.value === 'delete' && typed.trim() !== 'DELETE')
              }
              className={selected.style === 'red' ? 'ac-critical' : 'gold51'}
            >
              {saving ? 'Saving…' : selected.title}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
