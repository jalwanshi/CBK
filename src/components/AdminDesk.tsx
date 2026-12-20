import { Fragment, useRef, useEffect, useState } from 'react';
import {
  Activity,
  Settings2,
  Megaphone,
  FileCheck2,
  TriangleAlert,
  CalendarCheck,
  CarFront,
  Wallet,
  ReceiptText,
  Coins,
  SlidersHorizontal,
  X,
  Headphones,
  Send,
  ShieldCheck,
  Search,
  RefreshCw,
  StickyNote,
  ArrowUpRight,
  MessageCircle,
  CheckCheck,
  Clock3,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Entry } from './Access';
import { formatDateTimeIST as date } from '../lib/format';
import './adminDesk.css';

export async function deskRPC(op: string, args: Record<string, unknown> = {}) {
  if (!supabase || !navigator.onLine) throw Error('Internet required');
  const { data, error } = await supabase.rpc('activity_v52', { op, args });
  if (error)
    throw Error(
      error.code === 'PGRST202'
        ? 'Install 012_admin_activity.sql first'
        : error.message,
    );
  return data;
}
type Request = {
  title: string;
  detail: string;
  action: string;
  input?: string;
  max?: number;
  danger?: boolean;
  phrase?: string;
  run: (text: string) => Promise<void>;
};
export function DeskBox({
  request: r,
  close,
}: {
  request: Request;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, write] = useState(''),
    [confirm, type] = useState(''),
    [busy, wait] = useState(false),
    [err, fail] = useState('');
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="db-modal"
      aria-labelledby="db-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          wait(true);
          fail('');
          try {
            await r.run(text.trim());
            close();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <h2 id="db-title">
          <ShieldCheck />
          {r.title}
        </h2>
        <p>{r.detail}</p>
        {r.input && (
          <label>
            {r.input}
            <textarea
              autoFocus
              required
              rows={4}
              value={text}
              maxLength={r.max || 240}
              onChange={(e) => write(e.target.value)}
            />
            <small>
              {text.length} / {r.max || 240}
            </small>
          </label>
        )}
        {r.phrase && (
          <label>
            Type {r.phrase} to confirm
            <input
              value={confirm}
              onChange={(e) => type(e.target.value)}
              autoComplete="off"
            />
          </label>
        )}
        {err && <p role="alert">{err}</p>}
        <div>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className={r.danger ? 'db-red' : 'gold51'}
            disabled={
              busy ||
              (!!r.input && text.trim().length < 3) ||
              (!!r.phrase && r.phrase !== confirm)
            }
          >
            {busy ? 'Saving…' : r.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
type Person = { id: string; name: string; business: string; email: string };
export function Timeline({
  people,
  target = '',
  initial = '',
  visit,
  reply,
  revision,
}: {
  people: Person[];
  target?: string;
  initial?: string;
  visit: (id: string) => void;
  reply: (e: Entry) => void;
  revision: unknown;
}) {
  const [kind, filter] = useState(initial),
    [owner, select] = useState(target),
    [query, search] = useState(''),
    [days, period] = useState(''),
    [rows, set] = useState<Entry[]>([]),
    [more, next] = useState(false),
    [busy, wait] = useState(false),
    [err, fail] = useState(''),
    [open, count] = useState<number>(),
    [stamp, record] = useState('');
  const generation = useRef(0);
  async function get(append = false) {
    const seq = ++generation.current;
    wait(true);
    fail('');
    const cursor = append ? rows.at(-1) : null;
    try {
      const d = await deskRPC('list', {
        target: owner || undefined,
        kind,
        days,
        q: query,
        at: cursor?.at,
        id: cursor?.id,
      });
      if (seq !== generation.current) return;
      set((old) => [...(append ? old : []), ...d.rows.slice(0, 25)]);
      next(d.rows.length > 25);
      count(d.open);
      record(date(new Date().toISOString()));
    } catch (e) {
      if (seq === generation.current) fail((e as Error).message);
    } finally {
      if (seq === generation.current) wait(false);
    }
  }
  useEffect(() => {
    set([]);
    next(false);
    wait(true);
    const timer = setTimeout(() => void get(), 250);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [kind, owner, days, query, revision]);
  const names = new Map(
    people.map((p) => [p.id, p.business || p.name || p.email || 'Account']),
  );
  const [expanded, toggle] = useState(false);
  const labels: Record<string, string> = {
    open: 'Open tickets',
    resolved: 'Resolved',
    activity: 'Business changes',
    support: 'Support',
    security: 'Security',
    note: 'Private note',
    admin: 'Admin action',
    notice: 'Announcement',
    application: 'Verification',
    error: 'App error',
  };
  const icons: Record<string, typeof Activity> = {
    support: Headphones,
    note: StickyNote,
    security: ShieldCheck,
    admin: Settings2,
    notice: Megaphone,
    application: FileCheck2,
    error: TriangleAlert,
    bookings: CalendarCheck,
    vehicles: CarFront,
    payments: Wallet,
    bills: ReceiptText,
    expenses: Coins,
  };
  const objects: Record<string, string> = {
    bookings: 'Booking',
    vehicles: 'Vehicle',
    payments: 'Payment',
    bills: 'Invoice',
    expenses: 'Expense',
  };
  const verbs: Record<string, string> = {
    insert: 'added',
    update: 'updated',
    delete: 'removed',
  };
  const day = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const time = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
  const today = day.format(new Date()),
    yesterday = day.format(Date.now() - 86400000);
  const active = !!(kind || days || query || (!target && owner));
  function clear() {
    filter('');
    period('');
    search('');
    select(target);
  }
  return (
    <section className="box51 trail">
      <header className="tr-head">
        <div>
          <span>
            <Activity size={16} />
            {target ? 'ACCOUNT HISTORY' : 'SUPER ADMIN'}
          </span>
          <h2>
            {target
              ? names.get(target) || 'User activity'
              : 'Activity & support'}
          </h2>
          <small role="status">
            {busy
              ? 'Updating…'
              : err
                ? 'Refresh failed'
                : stamp
                  ? 'Updated ' + stamp + ' IST'
                  : ''}
          </small>
        </div>
        <button
          aria-label="Refresh activity"
          disabled={busy}
          onClick={() => void get()}
        >
          <RefreshCw size={18} className={busy ? 'animate-spin' : ''} />
        </button>
      </header>
      <div className="tr-nav">
        {['', 'activity', 'open', 'security'].map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => filter(k)}>
            {k === 'open'
              ? 'Tickets' + (owner || open === undefined ? '' : ' · ' + open)
              : k === 'activity'
                ? 'Business'
                : k === 'security'
                  ? 'Security'
                  : 'All'}
          </button>
        ))}
      </div>
      <div className="tr-controls">
        <label>
          <Search size={17} />
          <input
            type="search"
            placeholder="Search messages & events"
            aria-label="Search messages and events"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          aria-label="Activity filters"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          <SlidersHorizontal size={17} />
          <span>Filters</span>
        </button>
      </div>
      {expanded && (
        <div className="tr-options">
          {!target && (
            <select
              aria-label="Account"
              value={owner}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">All accounts</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {names.get(p.id)} · {p.email}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Category"
            value={kind}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All categories</option>
            {Object.entries(labels).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select
            aria-label="Date range"
            value={days}
            onChange={(e) => period(e.target.value)}
          >
            <option value="">All dates</option>
            <option value="1">Last 24 hours</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </div>
      )}
      {active && (
        <div className="tr-reset">
          <small>
            {[
              labels[kind],
              days &&
                (days === '1' ? 'Last 24 hours' : 'Last ' + days + ' days'),
              !target && names.get(owner),
              query && '“' + query + '”',
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          <button onClick={clear}>
            Clear <X size={14} />
          </button>
        </div>
      )}
      {err && <p role="alert">{err}</p>}
      {!busy && !err && !rows.length && (
        <div className="tr-empty">
          <CalendarCheck />
          <b>{active ? 'No matching activity' : 'No activity yet'}</b>
          {active && <button onClick={clear}>Show all events</button>}
        </div>
      )}
      <div className="tr-list">
        {rows.map((x, i) => {
          const when = new Date(x.at),
            d = day.format(when),
            section = !i || day.format(new Date(rows[i - 1].at)) !== d;
          const [verb, obj] = (x.body || '').split(' · ');
          const change = x.kind === 'activity' && objects[obj] && verbs[verb];
          const ticket = x.kind === 'support';
          const title = change
            ? objects[obj] + ' ' + verbs[verb]
            : ticket
              ? x.reply
                ? 'Ticket resolved'
                : 'Open ticket'
              : labels[x.kind] || x.kind;
          const Glyph = change ? icons[obj] : icons[x.kind] || Activity;
          const tone = change
            ? verb === 'delete'
              ? 'red'
              : verb === 'insert'
                ? 'green'
                : 'blue'
            : ticket
              ? x.reply
                ? 'green'
                : 'gold'
              : ['security', 'error'].includes(x.kind)
                ? 'red'
                : x.kind === 'note'
                  ? 'purple'
                  : 'blue';
          const who = x.who ? names.get(x.who) || 'Former account' : 'Platform';
          return (
            <Fragment key={x.id}>
              {section && (
                <h3>
                  {d === today
                    ? 'Today · '
                    : d === yesterday
                      ? 'Yesterday · '
                      : ''}
                  {d}
                  <span>IST</span>
                </h3>
              )}
              <article data-tone={tone}>
                <i>
                  <Glyph size={18} />
                </i>
                <div className="tr-text">
                  <div>
                    <b>{title}</b>
                    <time dateTime={x.at}>{time.format(when)}</time>
                  </div>
                  {!target && <small>{who}</small>}
                  {!change && <p>{x.body}</p>}
                  {x.reply && (
                    <blockquote>
                      <strong>Admin reply</strong>
                      <p>{x.reply}</p>
                    </blockquote>
                  )}
                </div>
                {((ticket && !x.reply) ||
                  (!target && x.who && names.has(x.who))) && (
                  <footer>
                    {ticket && !x.reply && (
                      <button className="tr-answer" onClick={() => reply(x)}>
                        <Send size={14} /> Reply & close
                      </button>
                    )}
                    {!target && x.who && names.has(x.who) && (
                      <button
                        aria-label={'View ' + who}
                        onClick={() => visit(x.who!)}
                      >
                        View user <ArrowUpRight size={14} />
                      </button>
                    )}
                  </footer>
                )}
              </article>
            </Fragment>
          );
        })}
      </div>
      {more && (
        <button disabled={busy} onClick={() => void get(true)}>
          Load earlier activity
        </button>
      )}
    </section>
  );
}
export function Inbox({ messages, hi }: { messages: Entry[]; hi: boolean }) {
  const [items, set] = useState<Entry[]>([]),
    [err, fail] = useState('');
  useEffect(() => {
    let live = true;
    deskRPC('inbox')
      .then((d) => {
        if (live) {
          set(d);
          fail('');
        }
      })
      .catch(() => {
        if (live)
          fail(hi ? 'पुराने संदेश उपलब्ध नहीं हैं।' : 'Older tickets unavailable.');
      });
    return () => {
      live = false;
    };
  }, [messages]);
  const merged = Array.from(
    new Map([...items, ...messages].map((x) => [x.id, x])).values(),
  ).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <div className="db-inbox">
      {err && <small>{err}</small>}
      {!merged.length && (
        <p>{hi ? 'अभी कोई संदेश नहीं है।' : 'No messages yet.'}</p>
      )}
      {merged.map((x) => (
        <article key={x.id}>
          <b>
            {x.kind === 'support' ? (
              x.reply ? (
                <>
                  <CheckCheck size={16} />
                  {hi ? 'हल हुआ' : 'Resolved'}
                </>
              ) : (
                <>
                  <Clock3 size={16} />
                  {hi ? 'उत्तर बाकी' : 'Awaiting reply'}
                </>
              )
            ) : (
              <>
                <MessageCircle size={16} />
                {hi ? 'सूचना' : 'Announcement'}
              </>
            )}
          </b>
          <small>{date(x.at)} IST</small>
          <p>{x.body}</p>
          {x.reply && (
            <blockquote>
              <b>{hi ? 'एडमिन का उत्तर' : 'Admin reply'}</b>
              <p>{x.reply}</p>
            </blockquote>
          )}
        </article>
      ))}
    </div>
  );
}
