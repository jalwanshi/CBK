import { useRef, useEffect, useState } from 'react';
import {
  Activity,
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
  return (
    <section className="box51 db-time">
      <header>
        <h2>
          <Activity />
          {target ? 'Account history' : 'Activity & support'}
        </h2>
        <button
          aria-label="Refresh activity"
          disabled={busy}
          onClick={() => void get()}
        >
          <RefreshCw size={16} />
        </button>
      </header>
      <div className="db-tabs">
        {[
          ['', 'All events'],
          ['open', 'Open' + (target || open === undefined ? '' : ' · ' + open)],
          ['resolved', 'Resolved'],
          ['security', 'Security'],
        ].map(([k, l]) => (
          <button key={k} aria-pressed={kind === k} onClick={() => filter(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="db-filters">
        <label>
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search messages and events"
            aria-label="Search activity"
          />
        </label>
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
          {[
            'open',
            'resolved',
            'support',
            'activity',
            'security',
            'admin',
            'note',
            'notice',
            'application',
            'error',
          ].map((k) => (
            <option key={k} value={k}>
              {k === 'activity'
                ? 'Business changes'
                : k[0].toUpperCase() + k.slice(1)}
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
      <small role="status">
        {busy
          ? 'Loading…'
          : err
            ? 'Refresh failed'
            : stamp
              ? 'Updated ' + stamp + ' IST'
              : ''}
      </small>
      {err && <p role="alert">{err}</p>}
      {!busy && !err && !rows.length && <p>No matching events.</p>}
      {rows.map((x) => {
        const support = x.kind === 'support';
        const Glyph = support
          ? Headphones
          : x.kind === 'note'
            ? StickyNote
            : x.kind === 'security'
              ? ShieldCheck
              : Activity;
        return (
          <article key={x.id} data-type={x.kind}>
            <i>
              <Glyph size={18} />
            </i>
            <div>
              <header>
                <b>
                  {x.who ? names.get(x.who) || 'Former account' : 'Platform'}
                </b>
                <small>{date(x.at)} IST</small>
              </header>
              <em>
                {support
                  ? x.reply
                    ? 'Resolved'
                    : 'Open ticket'
                  : x.kind === 'note'
                    ? 'Private note'
                    : x.kind}
              </em>
              <p>
                {x.kind === 'activity'
                  ? x.body
                      .replace(/^insert · /, 'Added · ')
                      .replace(/^update · /, 'Updated · ')
                      .replace(/^delete · /, 'Removed · ')
                  : x.body}
              </p>
              {x.reply && (
                <blockquote>
                  <b>Admin reply</b>
                  <p>{x.reply}</p>
                </blockquote>
              )}
              <footer>
                {support && !x.reply && (
                  <button onClick={() => reply(x)}>
                    <Send size={15} />
                    Reply & close
                  </button>
                )}
                {!target && x.who && names.has(x.who) && (
                  <button onClick={() => visit(x.who!)}>
                    View user
                    <ArrowUpRight size={15} />
                  </button>
                )}
              </footer>
            </div>
          </article>
        );
      })}
      {more && (
        <button disabled={busy} onClick={() => void get(true)}>
          Load more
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
