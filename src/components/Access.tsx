import { LockScreen, Launch, pinHint } from './LockScreen';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { compressImageFile } from '../lib/media';
import { supabase } from '../lib/supabase';
import { readLocal, storeLocal } from '../lib/localVault';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { formatDateTimeIST } from '../lib/format';
import { Icon } from './Icon';
import { version } from '../../package.json';

export type Entry = {
  id: string;
  kind: string;
  body: string;
  at: string;
  reply?: string;
  who?: string;
};
export type Access = {
  state: string;
  original: string;
  admin: boolean;
  note: string;
  deadline: string;
  code: string;
  pin: boolean;
  disabled: string[];
  banner: string;
  messages: Entry[];
  minimum: number;
};
export async function portal<T = boolean>(
  op: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!supabase || !navigator.onLine) throw Error('Internet required');
  const { data, error } = await supabase.rpc('portal_v51', { op, args });
  if (error) throw Error(error.message);
  return data as T;
}
const Ctx = createContext<{
  me: Access;
  refresh: () => Promise<void>;
  lock: () => void;
} | null>(null);
export const useAccess = () => useContext(Ctx)!;
const resume = 'sb.review.v51';
export function rememberReview(owner: string, booking?: string) {
  sessionStorage.setItem(
    resume,
    JSON.stringify({ owner, booking, time: Date.now() }),
  );
}
function destination(uid: string) {
  try {
    const r = JSON.parse(sessionStorage.getItem(resume) || 'null');
    if (
      r?.owner === uid &&
      Date.now() - r.time < 300000 &&
      Date.now() >= r.time
    ) {
      if (!r.booking) return '/settings?review=reset';
      if (/^[a-f0-9-]{36}$/i.test(r.booking))
        return '/bookings/' + r.booking + '?review=trip';
    }
  } catch {
    /* normal navigation */
  }
  return '';
}
export function useReview(mode: string) {
  const loc = useLocation();
  const [open] = useState(
    () => new URLSearchParams(loc.search).get('review') === mode,
  );
  useEffect(() => {
    if (open) {
      sessionStorage.removeItem(resume);
      history.replaceState(history.state, '', loc.pathname);
    }
  }, [open, loc.pathname]);
  return open;
}
function Frame({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  return (
    <main className="desk51 frame51">
      <div>
        <img
          alt="SafarBook"
          width="146"
          src="/brand/generated/logo-light.png"
        />
        {children}
        <button onClick={() => void signOut()}>
          <Icon name="logout" />
          Sign out
        </button>
      </div>
    </main>
  );
}
function Digits({
  value,
  set,
  label,
}: {
  value: string;
  set: (x: string) => void;
  label: string;
}) {
  return (
    <input
      required
      className="pin51"
      aria-label={label}
      placeholder={label}
      inputMode="numeric"
      type="password"
      autoComplete="off"
      pattern="[0-9]{4}"
      maxLength={4}
      value={value}
      onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
    />
  );
}
function PIN() {
  const { signInWithGoogle, user } = useAuth();
  const { me, refresh, lock } = useAccess();
  const [pin, set] = useState(''),
    [confirm, repeat] = useState(''),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [edit, toggle] = useState(false);
  async function run(remove = false) {
    if (busy) return;
    wait(true);
    msg('');
    try {
      if (
        !remove &&
        (/^(\d)\1{3}$/.test(pin) || ['1234', '4321'].includes(pin))
      )
        throw Error('Choose a less predictable PIN');
      if (!remove && pin !== confirm) throw Error('PINs do not match');
      const ok = await portal<true | { locked: boolean }>('change_pin', {
        value: remove ? '' : pin,
      });
      if (ok !== true)
        throw Error(ok.locked ? 'Try again after 15 minutes' : 'Incorrect PIN');
      {
        toggle(false);
        await refresh();
        msg(remove ? 'MPIN disabled' : 'MPIN saved');
      }
    } catch (e) {
      msg((e as Error).message);
    } finally {
      wait(false);
      set('');
      repeat('');
    }
  }
  async function recover() {
    if (!me.pin) {
      if (user) sessionStorage.setItem('pinSettings', user.id);
      await signInWithGoogle();
      return;
    }
    if (
      !window.confirm(
        'Verify with the same Google account to remove your MPIN?',
      )
    )
      return;
    sessionStorage.setItem(
      'recover51',
      JSON.stringify({
        uid: (await supabase?.auth.getSession())?.data.session?.user.id,
        time: Date.now(),
      }),
    );
    await signInWithGoogle();
  }
  return (
    <section className="box51">
      <h2>
        <Icon name="shield" />
        4-digit MPIN
      </h2>
      <p>
        Optional app lock on launch and after 5 minutes away. Unlocking needs
        internet.
      </p>
      {
        <div className="row51">
          <button onClick={() => toggle(!edit)}>
            {edit ? 'Close' : me.pin ? 'Change PIN' : 'Set PIN'}
          </button>
          {me.pin && <button onClick={lock}>Lock now</button>}
        </div>
      }
      {edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <Digits label="MPIN" value={pin} set={set} />
          {<Digits label="Repeat" value={confirm} set={repeat} />}
          <button className="gold51" disabled={busy}>
            Save MPIN
          </button>
          {me.pin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(true)}
            >
              Disable MPIN
            </button>
          )}
        </form>
      )}
      {err && <p role="alert">{err}</p>}
      {err.includes('Sign in') && (
        <button onClick={() => void recover()}>Verify again with Google</button>
      )}
    </section>
  );
}
export function AccessGate({ children }: { children: ReactNode }) {
  const { user, signOut, isProfileComplete, profileLoading } = useAuth();
  const uid = user!.id;
  const [knownPin] = useState(() => pinHint(uid));
  const loc = useLocation();
  const [me, set] = useState<Access>(),
    [err, error] = useState(''),
    [open, unlock] = useState(false);
  const refresh = useCallback(async () => {
    try {
      let data: Access;
      if (!navigator.onLine) {
        const local = await readLocal<{ until: number; data: Access }>(
          'access51',
          uid,
        );
        if (
          pinHint(uid) ||
          !local ||
          local.until < Date.now() ||
          local.data.pin
        )
          throw Error('Reconnect to verify your account');
        data = local.data;
      } else {
        data = await portal<Access>('me', { version });
        if (data?.state === 'logout') {
          await signOut();
          return;
        }
        if (!data?.state || !Array.isArray(data.disabled))
          throw Error('Account check unavailable');
        const recovery = JSON.parse(
          sessionStorage.getItem('recover51') || 'null',
        );
        if (recovery) {
          sessionStorage.removeItem('recover51');
          if (
            recovery.uid === uid &&
            Date.now() - recovery.time < 300000 &&
            data.pin &&
            window.confirm('Remove the MPIN for this account?')
          ) {
            await portal('change_pin', { value: '' });
            data.pin = false;
          }
        }
        pinHint(uid, data.pin);
        if (!data.pin) unlock(false);
        await storeLocal(
          'access51',
          !data.pin && !data.admin && data.state === 'approved'
            ? { until: Date.now() + 86400000, data: { ...data, messages: [] } }
            : null,
          uid,
        ).catch(() => {});
      }
      set(data);
      error('');
    } catch (e) {
      error((e as Error).message);
    }
  }, [uid, signOut]);
  useEffect(() => {
    let hidden = 0;
    function visible() {
      if (document.hidden) hidden = Date.now();
      else {
        if (hidden && Date.now() - hidden >= 300000) unlock(false);
        void refresh();
      }
    }
    void refresh();
    const report = () => {
      if (navigator.onLine)
        void portal('error', {
          value:
            'UI exception · ' +
            version +
            ' · ' +
            location.pathname
              .split('/')[1]
              .replace(/[^a-z-]/g, '')
              .slice(0, 20),
        }).catch(() => {});
    };
    window.addEventListener('error', report);
    window.addEventListener('unhandledrejection', report);
    const timer = setInterval(() => {
      if (!document.hidden && navigator.onLine) void refresh();
    }, 60000);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('error', report);
      window.removeEventListener('unhandledrejection', report);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);
  const restricted =
    me && ['maintenance', 'suspended', 'blocked', 'closed'].includes(me.state);
  if (!open && !restricted && (me ? me.pin : knownPin && !err))
    return (
      <LockScreen
        ready={!!me}
        verify={async (value) => {
          const result = await portal<true | { locked: boolean }>('pin', {
            value,
          });
          if (result !== true)
            throw Error(
              result.locked ? 'Try again after 15 minutes' : 'Incorrect MPIN',
            );
        }}
        onUnlock={() => unlock(true)}
      />
    );
  if (!me && !err) return <Launch />;
  if (!me)
    return (
      <Frame>
        <p>{err}</p>
        {err && <button onClick={() => void refresh()}>Retry</button>}
      </Frame>
    );
  let content = children;
  if (restricted)
    content = (
      <Frame>
        <h1>{me.state}</h1>
        <p>{me.note || me.banner}</p>
        <button onClick={() => void refresh()}>Refresh status</button>
      </Frame>
    );
  else if (!me.admin && me.minimum > 51)
    content = (
      <Frame>
        <h2>Update required</h2>
        <button
          onClick={() =>
            void navigator.serviceWorker?.getRegistration().then(async (r) => {
              await r?.update();
              location.reload();
            })
          }
        >
          Check for updates
        </button>
      </Frame>
    );
  else if (
    !profileLoading &&
    isProfileComplete &&
    loc.pathname !== '/profile'
  ) {
    const dest =
      loc.pathname === '/'
        ? sessionStorage.getItem('pinSettings') === uid
          ? '/settings'
          : destination(uid)
        : '';
    if (loc.pathname === '/settings') sessionStorage.removeItem('pinSettings');
    if (dest) content = <Navigate replace to={dest} />;
    else if (
      (loc.pathname === '/bookings/new' &&
        (me.state === 'readonly' || me.disabled.includes('new_booking'))) ||
      (loc.pathname.endsWith('/edit') &&
        (me.state === 'readonly' || me.disabled.includes('edit_booking')))
    )
      content = (
        <Frame>
          <h2>Booking changes restricted</h2>
          <p>Contact your administrator for access.</p>
          <Link to="/">Back to dashboard</Link>
        </Frame>
      );
    else if (
      !['approved', 'grace', 'readonly'].includes(me.state) ||
      loc.pathname === '/verification'
    )
      content = (
        <Frame>
          <Verification />
        </Frame>
      );
  }
  return (
    <Ctx.Provider value={{ me, refresh, lock: () => unlock(false) }}>
      {content}
    </Ctx.Provider>
  );
}
function Verification() {
  const { me, refresh } = useAccess();
  const { user } = useAuth();
  const [kind, select] = useState('Vehicle owner'),
    [value, set] = useState(''),
    [file, pick] = useState<File>(),
    [err, msg] = useState(''),
    [busy, wait] = useState(false);
  async function apply() {
    if (!supabase || !user || !file || busy) return;
    wait(true);
    msg('');
    try {
      if (
        file.size > 3145728 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      )
        throw Error('JPG, PNG or WebP under 3 MB required');
      const b = supabase.storage.from('proof51'),
        path = user.id + '/' + me.code;
      const compressed = await compressImageFile(file, {
        maxDimension: 1600,
        maxBytes: 650000,
      });
      const upload = () =>
        b.upload(path, compressed.blob, {
          contentType: compressed.contentType,
        });
      const uploaded = await upload();
      if (uploaded.error) {
        if (!/already exists|duplicate/i.test(uploaded.error.message))
          throw uploaded.error;
        const gone = await b.remove([path]);
        if (gone.error) throw gone.error;
        const second = await upload();
        if (second.error) throw second.error;
      }
      await portal('apply', { value, kind });
      await refresh();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const pending = me.original === 'pending';
  return (
    <>
      <section className="box51">
        <h2>
          <Icon name="shield" />
          {pending ? 'Under review' : 'Business verification'}
        </h2>
        <p>
          SB · {me.code.slice(0, 8).toUpperCase()} · {me.original}
        </p>
        {me.note && <strong>{me.note}</strong>}
        {['new', 'grace', 'correction'].includes(me.original) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apply();
            }}
          >
            <select
              aria-label="Business type"
              value={kind}
              onChange={(e) => select(e.target.value)}
            >
              {[
                'Vehicle owner',
                'Owner driver',
                'Fleet',
                'Travel agency',
                'Booking agent',
                'Wedding contractor',
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <textarea
              placeholder="Service city, vehicle model or agency details"
              required
              minLength={5}
              maxLength={450}
              value={value}
              onChange={(e) => set(e.target.value)}
            />
            <p>
              Upload a vehicle photo with the code above on paper, or business
              proof. Mask personal numbers, addresses and customer details. A
              photo alone cannot prove ownership.
            </p>
            <input
              type="file"
              required
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <label>
              <input type="checkbox" required /> Share this proof privately for
              admin review.
            </label>
            <button className="gold51" disabled={busy}>
              Submit for approval
            </button>
          </form>
        )}
        {err && <p role="alert">{err}</p>}
        <button onClick={() => void refresh()}>Check status</button>
        <Link to="/profile">Edit profile</Link>
        {['grace', 'approved', 'readonly'].includes(me.state) && (
          <Link to="/">Back to business</Link>
        )}
      </section>
      <Support />
    </>
  );
}
function Support() {
  const { me, refresh } = useAccess();
  const [value, set] = useState(''),
    [info, msg] = useState('');
  return (
    <section className="box51">
      <h2>
        <Icon name="message" />
        Inbox & support
      </h2>
      {me.messages.map((x) => (
        <div key={x.id}>
          <small>{formatDateTimeIST(x.at)}</small>
          <p>{x.body}</p>
          <strong>{x.reply}</strong>
        </div>
      ))}
      <textarea
        value={value}
        onChange={(e) => set(e.target.value)}
        maxLength={500}
        placeholder="Describe the issue. Never send PINs or passwords."
      />
      <button
        disabled={value.trim().length < 3}
        onClick={() =>
          void portal('support', { value })
            .then(() => {
              set('');
              msg('Sent');
              return refresh();
            })
            .catch((e) => msg(e.message))
        }
      >
        Contact support
      </button>
      <p>{info}</p>
    </section>
  );
}
export function AdminLink() {
  const { me } = useAccess();
  return me.admin ? (
    <div className="desk51">
      <Link className="navy51" to="/admin">
        <Icon name="shield" />
        Super Admin
        <Icon name="arrowRight" />
      </Link>
    </div>
  ) : null;
}
export function SettingsAccess() {
  return (
    <div className="desk51">
      <AdminLink />
      <PIN />
      <Support />
    </div>
  );
}
export function AccessBanner() {
  const { me } = useAccess();
  const { lang } = usePreferences();
  return (
    <div className="desk51">
      {me.banner && <p className="box51">{me.banner}</p>}
      {['grace', 'readonly'].includes(me.state) && (
        <Link className="navy51" to="/verification">
          <Icon name="shield" />
          {me.state === 'readonly'
            ? 'Read only'
            : lang === 'hi'
              ? 'व्यवसाय सत्यापित करें'
              : 'Verify business'}{' '}
          ·{' '}
          {me.original === 'pending'
            ? 'Under review'
            : formatDateTimeIST(me.deadline)}
        </Link>
      )}
    </div>
  );
}
