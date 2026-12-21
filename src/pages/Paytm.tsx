import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { usePreferences } from '../context/PreferencesContext';
import { payText } from '../i18n/translations';
import { supabase } from '../lib/supabase';
import { formatINR as money, formatDateTimeIST as date } from '../lib/format';
import { Copy, Itinerary, Breakdown, type RequestRow } from './connectShared';
import './paytm.css';

type Mode = 'stage' | 'live';
type Phase =
  'ready' | 'pending' | 'paid' | 'failed' | 'review' | 'refunded' | 'test';
export type Gateway = {
  order: string;
  state: Phase;
  environment: Mode;
  reference?: string;
  refund?: string;
};
const sessionKey = (order: string) => 'sb.checkout.' + order;
export function restoreTracking() {
  const params = new URLSearchParams(location.hash.slice(1));
  const order = params.get('paytm');
  if (order && /^SB[a-f0-9]{32}$/.test(order)) {
    try {
      const token = sessionStorage.getItem(sessionKey(order));
      if (token) return token;
    } catch {
      /* cross-browser return */
    }
    return 'missing';
  }
  return params.get('track');
}
function useWords() {
  return payText[usePreferences().lang];
}
export function Options({
  mode,
  selected,
  change,
}: {
  mode: Mode;
  selected: boolean;
  change: (v: boolean) => void;
}) {
  const w = useWords();
  return (
    <div className="pgOptions" role="group" aria-label={w.method}>
      <strong>
        <Icon name="wallet" size={18} />
        {w.method}
      </strong>
      {[true, false].map((auto) => (
        <button
          type="button"
          key={String(auto)}
          aria-pressed={auto === selected}
          onClick={() => change(auto)}
        >
          <span className="pgTile">
            <Icon name={auto ? 'creditCard' : 'qrCode'} />
          </span>
          <span>
            <b>
              {auto
                ? mode === 'stage'
                  ? 'Paytm · TEST'
                  : 'Paytm UPI'
                : w.manual}
            </b>
            <small>
              {auto ? (mode === 'stage' ? w.demo : w.instant) : w.utr}
            </small>
          </span>
          <i>{auto === selected && <Icon name="check" size={16} />}</i>
        </button>
      ))}
    </div>
  );
}
async function call(input: object) {
  if (!supabase) throw Error();
  const { data, error } = await supabase.functions.invoke('paytm', {
    body: input,
  });
  if (error || !data) throw Error();
  return data;
}
export function GatewayCard({
  r,
  seconds,
  refresh,
}: {
  r: RequestRow;
  seconds: number;
  refresh: () => Promise<void>;
}) {
  const w = useWords();
  const g = r.gateway!,
    q = r.quote,
    phase = g.state,
    order = g.order;
  const [loading, set] = useState(false),
    [problem, alert] = useState('');
  const lock = useRef(false);
  const latest = useRef(refresh);
  latest.current = refresh;
  const pending = phase === 'pending',
    expired = phase === 'ready' && seconds < 30;
  const paid = phase === 'paid' && r.state === 'confirmed';
  const stopped = phase === 'paid' && !paid;
  const ready = phase === 'ready' && !expired;
  const headline = stopped ? w.cancel : expired ? w.expired : w[phase];
  async function recheck() {
    if (lock.current) return;
    lock.current = true;
    set(true);
    alert('');
    try {
      if (pending || phase === 'failed') await call({ op: 'check', order });
    } catch {
      alert(w.error);
    } finally {
      await latest.current();
      lock.current = false;
      set(false);
    }
  }
  useEffect(() => {
    if (!pending) return;
    let n = 0;
    const check = () => {
      if (!document.hidden && n++ < 20) void recheck();
    };
    const timer = setInterval(check, 12000);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [pending, order]);
  useEffect(() => {
    function onReturn(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener('pageshow', onReturn);
    return () => window.removeEventListener('pageshow', onReturn);
  }, []);
  async function start() {
    if (!ready || lock.current) return;
    lock.current = true;
    set(true);
    alert('');
    try {
      sessionStorage.setItem(sessionKey(order), r.token);
      const res = await call({ op: 'start', token: r.token });
      if (
        res.order !== order ||
        res.environment !== g.environment ||
        !/^[A-Za-z0-9]{6,30}$/.test(res.mid) ||
        !res.txnToken
      )
        throw Error();
      const host =
        g.environment === 'live'
          ? 'https://secure.paytmpayments.com'
          : 'https://securestage.paytmpayments.com';
      const form = document.createElement('form');
      form.method = 'POST';
      form.action =
        host +
        '/theia/api/v1/showPaymentPage?' +
        new URLSearchParams({ mid: res.mid, orderId: order });
      for (const [name, value] of Object.entries({
        mid: res.mid,
        orderId: order,
        txnToken: res.txnToken,
      })) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = String(value);
        form.append(input);
      }
      document.body.append(form);
      form.submit();
      form.remove();
      setTimeout(() => {
        if (!document.hidden) {
          lock.current = false;
          set(false);
          void latest.current();
        }
      }, 12000);
    } catch {
      alert(w.error);
      lock.current = false;
      set(false);
      await latest.current();
    }
  }
  return (
    <section className="pgPanel">
      {g.environment === 'stage' && <div role="alert">TEST · {w.demo}</div>}
      <div className="pgTicket" key={phase} aria-live="polite">
        <div className="pgRow">
          <strong>
            <Icon name="shield" size={18} /> Paytm UPI
          </strong>
          <span className="pgPill">
            {ready ? (
              <>
                <Icon name="clock" size={16} />
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, '0')}
              </>
            ) : (
              '5% ' + w.advance
            )}
          </span>
        </div>
        <div className="pgCenter">
          {!ready && (
            <span
              className={
                'pgMedal ' + (paid ? 'pgSuccess' : pending ? 'pgSpin' : '')
              }
            >
              <Icon
                name={
                  paid
                    ? 'check'
                    : pending
                      ? 'refresh'
                      : phase === 'review'
                        ? 'alert'
                        : 'info'
                }
                size={24}
              />
            </span>
          )}
          <h2>{headline}</h2>
          <b>{money(q.advance)}</b>
          <small>{q.brand}</small>
        </div>
        <div className="pgRow pgSplit">
          <span>
            {w.fare}
            <b>{money(q.total)}</b>
          </span>
          <span>
            {w.balance}
            <b>{money(q.due)}</b>
          </span>
        </div>
      </div>
      {ready ? (
        <>
          <button
            type="button"
            className="cxAction"
            disabled={loading}
            onClick={start}
          >
            <Icon name="creditCard" />
            {loading ? w.open : w.pay + ' · ' + money(q.advance)}
            <Icon name="arrowRight" size={18} />
          </button>
          <p>{w.hint}</p>
        </>
      ) : (
        <p>{stopped ? w.cancelHint : expired ? w.noPay : w.notes[phase]}</p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {paid && r.receipt && (
        <a className="cxAction" href={'/receipt/' + r.receipt}>
          <Icon name="receipt" />
          {w.receipt}
        </a>
      )}
      {paid && r.invoice && (
        <a href={'/public-bill/' + r.invoice.id + '?t=' + r.invoice.token}>
          {w.invoice} · {r.invoice.number}
        </a>
      )}
      {(expired || phase === 'failed' || phase === 'test') && (
        <a href={location.pathname}>{w.restart}</a>
      )}
      <Itinerary r={r} />
      <details>
        <summary>{w.breakdown}</summary>
        <Breakdown q={q} />
        <p>{q.terms}</p>
      </details>
      <small>
        Paytm · {order}
        {g.reference ? ' · Ref ••••' + g.reference : ''}
        {g.refund ? ' · Refund ••••' + g.refund : ''}
      </small>
      <div className="cxPair">
        <Copy label={w.track} value={location.href} />
        <button type="button" disabled={loading} onClick={recheck}>
          <Icon name="refresh" size={16} />
          {w.refresh}
        </button>
      </div>
    </section>
  );
}

type Item = {
  order_id: string;
  amount: number;
  created: string;
  state: Phase;
  environment: Mode;
  txn?: string;
  bank_ref?: string;
  note?: string;
  booking_number?: string;
  booking?: string;
  refund?: string;
};
type Account = {
  owner: string;
  enabled: boolean;
  environment?: Mode;
  suffix?: string;
  orders: Item[];
};
export function Payments() {
  const w = useWords();
  const [data, set] = useState<Account>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [edit, choose] = useState(''),
    [ref, update] = useState('');
  async function run(op = 'list', args: object = {}, order?: string) {
    if (!supabase) return;
    wait(true);
    fail('');
    try {
      if (order) await call({ op: 'check', order });
      const result = await supabase.rpc('paytm_desk', { op, args });
      if (result.error) throw result.error;
      set(result.data);
      choose('');
      update('');
    } catch {
      fail(w.deskError);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  return (
    <div className="pgPanel">
      {!data && busy && <div className="pgTicket">{w.loading}</div>}
      {data && (
        <>
          <div className="pgTicket">
            <div className="pgRow">
              <strong>
                <Icon name="wallet" />
                Paytm UPI
              </strong>
              <span className="pgPill">
                {data.enabled
                  ? data.environment === 'stage'
                    ? 'TEST'
                    : 'LIVE'
                  : w.off}
              </span>
            </div>
            <h2>{w.title}</h2>
            <small>{w.text}</small>
            {data.suffix ? (
              <>
                <strong>
                  MID ••••{data.suffix} ·{' '}
                  {data.environment === 'stage' ? 'TEST' : 'Production'}
                </strong>
                {data.environment === 'stage' && <small>{w.demo}</small>}
                <button
                  className="cxAction"
                  disabled={busy}
                  onClick={() =>
                    void run('toggle', {
                      enabled: !data.enabled,
                      suffix: data.suffix,
                      environment: data.environment,
                    })
                  }
                >
                  {data.enabled ? w.disable : w.enable}
                </button>
              </>
            ) : (
              <>
                <small>{w.setup}</small>
                <Copy value={data.owner} label={w.copyId} />
              </>
            )}
          </div>
          <div className="pgRow">
            <strong>{w.orders}</strong>
            <button type="button" disabled={busy} onClick={() => void run()}>
              <Icon name="refresh" size={16} />
              {w.refresh}
            </button>
          </div>
          {!data.orders.length && (
            <article>
              <Icon name="receipt" />
              {w.empty}
            </article>
          )}
          {data.orders.map((o) => (
            <article className="pgItem" key={o.order_id}>
              <div className="pgRow">
                <strong>{money(o.amount)}</strong>
                <span className="pgStatus" data-phase={o.state}>
                  {o.environment === 'stage' ? 'TEST · ' : ''}
                  {o.state === 'paid' ? w.verified : w[o.state]}
                </span>
              </div>
              <small>{date(o.created)} IST</small>
              <small>{o.order_id}</small>
              {o.txn && <strong>Paytm · {o.txn}</strong>}
              {o.bank_ref && <small>Bank ref · {o.bank_ref}</small>}
              {o.refund && <small>Refund · {o.refund}</small>}
              {o.note && <p>{o.note}</p>}
              {o.booking && (
                <Link to={'/bookings/' + o.booking}>
                  {o.booking_number}
                  <Icon name="arrowRight" size={16} />
                </Link>
              )}
              {['pending', 'failed'].includes(o.state) && (
                <button
                  disabled={busy}
                  onClick={() => run('list', {}, o.order_id)}
                >
                  {w.check}
                </button>
              )}
              {o.state === 'review' &&
                o.txn &&
                (edit === o.order_id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run('refund', { order: o.order_id, reference: ref });
                    }}
                  >
                    <p>{w.refundNote}</p>
                    <label>
                      {w.refundRef}
                      <input
                        required
                        pattern="[a-zA-Z0-9_\\-]{6,64}"
                        value={ref}
                        onChange={(e) => update(e.target.value)}
                      />
                    </label>
                    <label className="cxCheck">
                      <input required type="checkbox" />
                      {w.refundCheck}
                    </label>
                    <button disabled={busy} className="cxAction">
                      {w.record}
                    </button>
                    <button type="button" onClick={() => choose('')}>
                      {w.close}
                    </button>
                  </form>
                ) : (
                  <button
                    onClick={() => {
                      choose(o.order_id);
                      update('');
                    }}
                  >
                    {w.record}
                  </button>
                ))}
            </article>
          ))}
        </>
      )}
      {error && (
        <div role="alert">
          {error}
          <button onClick={() => run()}>{w.refresh}</button>
        </div>
      )}
    </div>
  );
}
