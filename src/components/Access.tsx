import {
  ShieldCheck,
  Clock3,
  FileCheck2,
  Camera,
  ImagePlus,
  RefreshCw,
  ChevronRight,
  Check,
  LockKeyhole,
  UserRoundPen,
  Info,
  MessageCircle,
  LogOut,
  ArrowRight,
  CircleCheck,
  ClipboardList,
} from 'lucide-react';
import './verification.css';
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
  const [checked, stamp] = useState(0);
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
      if (navigator.onLine) stamp(Date.now());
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
      content = <Verification checked={checked} failed={!!err} />;
  }
  return (
    <Ctx.Provider value={{ me, refresh, lock: () => unlock(false) }}>
      {content}
    </Ctx.Provider>
  );
}
function Verification({
  checked,
  failed,
}: {
  checked: number;
  failed: boolean;
}) {
  const { me, refresh } = useAccess();
  const { user, signOut } = useAuth();
  const { lang, setLang, theme } = usePreferences();
  const t = (en: string, hi: string, hg: string) =>
    lang === 'hi' ? hi : lang === 'hinglish' ? hg : en;
  const [kind, select] = useState('Vehicle owner'),
    [value, set] = useState(''),
    [file, pick] = useState<File>(),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [checking, spin] = useState(false),
    [sent, submitted] = useState(false),
    [preview, display] = useState('');
  const invalid = t(
    'Choose a JPG, PNG or WebP up to 3 MB.',
    '3 MB तक की JPG, PNG या WebP फोटो चुनें।',
    '3 MB tak ki JPG, PNG ya WebP photo chunein.',
  );
  const photoCode = me.code.slice(0, 8).toUpperCase();
  const pending = me.original === 'pending' || (sent && failed);
  const approved = me.original === 'approved';
  const correction = me.original === 'correction';
  const rejected = me.original === 'rejected';
  const form = !pending && ['new', 'grace', 'correction'].includes(me.original);
  const canEnter = ['grace', 'approved', 'readonly'].includes(me.state);
  useEffect(() => {
    if (!file) {
      display('');
      return;
    }
    const url = URL.createObjectURL(file);
    display(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function check() {
    if (checking || busy) return;
    spin(true);
    try {
      await refresh();
    } finally {
      spin(false);
    }
  }
  async function apply() {
    if (!supabase || !user || !file || busy) return;
    wait(true);
    msg('');
    try {
      if (
        file.size > 3145728 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      )
        throw Error(invalid);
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
      await portal('apply', { value: value.trim(), kind });
      submitted(true);
      pick(undefined);
      await refresh();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const title = approved
    ? t('Business approved', 'व्यवसाय स्वीकृत', 'Business approved')
    : pending
      ? t('Under review', 'जाँच जारी है', 'Review chal raha hai')
      : correction
        ? t('Changes requested', 'सुधार ज़रूरी है', 'Sudhaar zaroori hai')
        : rejected
          ? t('Application declined', 'आवेदन अस्वीकृत', 'Application reject hui')
          : form
            ? t(
                'Verify your business',
                'व्यवसाय सत्यापन',
                'Business verify karein',
              )
            : t(
                'Read-only access',
                'केवल देखने की अनुमति',
                'Sirf dekhne ki permission',
              );
  const types = [
    'Vehicle owner',
    'Owner driver',
    'Fleet',
    'Travel agency',
    'Booking agent',
    'Wedding contractor',
  ];
  return (
    <main className="desk51 frame51 vf">
      <div>
        <header>
          <img
            src={'/brand/generated/logo-' + theme + '.png'}
            alt="SafarBook"
            width="146"
          />
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => setLang(e.target.value as typeof lang)}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="hinglish">Hinglish</option>
          </select>
        </header>
        <section className="vf-head">
          <span>
            {pending ? (
              <Clock3 />
            ) : approved ? (
              <CircleCheck />
            ) : (
              <ShieldCheck />
            )}
            SafarBook · {t('Verification', 'सत्यापन', 'Verification')}
          </span>
          <h1>{title}</h1>
          <p>
            {pending
              ? t(
                  'We received your proof. An admin will review it. No need to submit again.',
                  'आपका प्रमाण मिल गया है। एडमिन इसे जाँचेंगे। दोबारा भेजने की ज़रूरत नहीं है।',
                  'Proof mil gaya hai. Admin check karenge. Dobara submit karne ki zaroorat nahi hai.',
                )
              : approved
                ? t(
                    'Your account is ready to use.',
                    'आपका खाता तैयार है।',
                    'Ab aap app use kar sakte hain.',
                  )
                : rejected
                  ? t(
                      'Read the feedback below. Contact support if you need help.',
                      'नीचे कारण देखें। सहायता के लिए संदेश भेजें।',
                      'Neeche reason dekhein. Help ke liye support ko message karein.',
                    )
                  : correction
                    ? t(
                        'Update your details and submit a new photo.',
                        'जानकारी सुधारकर नई फोटो भेजें।',
                        'Details sahi karke nayi photo bhejein.',
                      )
                    : form
                      ? t(
                          'Tell us how you take bookings and share one photo for review.',
                          'बताएँ कि आप बुकिंग कैसे लेते हैं और जाँच के लिए एक फोटो भेजें।',
                          'Aap bookings kaise lete hain batayein aur ek photo bhejein.',
                        )
                      : t(
                          'Contact support to request full access.',
                          'पूरी पहुँच के लिए सहायता लें।',
                          'Full access ke liye support se baat karein.',
                        )}
          </p>
        </section>
        {me.note && (
          <article className="vf-note">
            <b>{t('Admin feedback', 'एडमिन का संदेश', 'Admin ka message')}</b>
            <p>{me.note}</p>
          </article>
        )}
        {me.state === 'grace' && me.deadline && (
          <p className="vf-note">
            {t(
              'Temporary access until',
              'अस्थायी पहुँच की सीमा',
              'Temporary access tak',
            )}{' '}
            · {formatDateTimeIST(me.deadline)}
          </p>
        )}
        {me.state === 'readonly' && (pending || form) && (
          <p className="vf-note">
            {t(
              'You can view your records but cannot edit them.',
              'आप रिकॉर्ड देख सकते हैं, बदल नहीं सकते।',
              'Abhi records sirf dekh sakte hain.',
            )}
          </p>
        )}
        {form ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim().length < 5) {
                msg(
                  t(
                    'Enter at least 5 characters.',
                    'कम से कम 5 अक्षर लिखें।',
                    'Kam se kam 5 characters likhein.',
                  ),
                );
                return;
              }
              void apply();
            }}
          >
            <fieldset disabled={busy || checking}>
              <section className="box51">
                <h2>
                  <i>1</i>
                  {t(
                    'Business details',
                    'व्यवसाय की जानकारी',
                    'Business details',
                  )}
                </h2>
                <label>
                  {t('Your role', 'आपका काम', 'Aapka kaam')}
                  <select value={kind} onChange={(e) => select(e.target.value)}>
                    {types.map((x, i) => (
                      <option key={x} value={x}>
                        {lang === 'hi'
                          ? [
                              'वाहन मालिक',
                              'मालिक व चालक',
                              'वाहन बेड़ा',
                              'ट्रैवल एजेंसी',
                              'बुकिंग एजेंट',
                              'शादी के वाहन ठेकेदार',
                            ][i]
                          : x}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t(
                    'Service area and work',
                    'सेवा क्षेत्र और काम',
                    'Area aur kaam',
                  )}
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={450}
                    placeholder={
                      types.indexOf(kind) < 3
                        ? t(
                            'Example: I drive an Ertiga in Bhiti and take local bookings.',
                            'जैसे, मैं भीटी में अर्टिगा चलाता हूँ और स्थानीय बुकिंग लेता हूँ।',
                            'Jaise, Bhiti mein Ertiga chalata hoon aur local booking leta hoon.',
                          )
                        : t(
                            'Example: I arrange wedding cars in Ayodhya.',
                            'जैसे, मैं अयोध्या में शादी के लिए गाड़ियाँ बुक करता हूँ।',
                            'Jaise, Ayodhya mein shaadi ke liye gaadi book karta hoon.',
                          )
                    }
                    value={value}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
                <small>
                  {t(
                    'Include your city and vehicle or agency details.',
                    'शहर और गाड़ी या एजेंसी की जानकारी दें।',
                    'City aur gaadi ya agency ki details likhein.',
                  )}{' '}
                  · {value.length}/450
                </small>
              </section>
              <section className="box51">
                <h2>
                  <i>2</i>
                  {t('Add one photo', 'एक फोटो लगाएँ', 'Ek photo lagayein')}
                </h2>
                <div className="vf-code">
                  <Camera />
                  <span>
                    {t('Your photo code', 'आपका फोटो कोड', 'Aapka photo code')}
                    <b>{photoCode}</b>
                  </span>
                </div>
                <p>
                  {t(
                    'Write this code on paper and photograph it next to your vehicle. Alternatively, upload a photo of your business proof, such as an agency signboard.',
                    'कोड कागज़ पर लिखकर गाड़ी के साथ उसकी फोटो लें। या अपने व्यवसाय का प्रमाण भेजें, जैसे एजेंसी के बोर्ड की फोटो।',
                    'Code paper par likh kar gaadi ke saath photo lein. Ya business proof ki photo dein, jaise agency ka signboard.',
                  )}
                </p>
                <small>
                  <Info size={15} />{' '}
                  {t(
                    'Hide personal numbers, addresses and customer details. A photo alone cannot prove ownership.',
                    'निजी नंबर, पता और ग्राहक की जानकारी छिपाएँ। केवल फोटो से मालिकाना हक साबित नहीं होता।',
                    'Personal number, address aur customer details chhupayein. Sirf photo se ownership prove nahi hoti.',
                  )}
                </small>
                <label className="vf-file">
                  {preview ? (
                    <img alt="Proof preview" src={preview} />
                  ) : (
                    <ImagePlus size={26} />
                  )}
                  <span>
                    {file
                      ? t('Change photo', 'फोटो बदलें', 'Photo badlein')
                      : t('Choose photo', 'फोटो चुनें', 'Photo chunein')}
                    <small>JPG, PNG, WebP · 3 MB max</small>
                  </span>
                  <ChevronRight size={18} />
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      msg('');
                      if (
                        f &&
                        (f.size > 3145728 ||
                          !['image/jpeg', 'image/png', 'image/webp'].includes(
                            f.type,
                          ))
                      ) {
                        msg(invalid);
                        e.target.value = '';
                        pick(undefined);
                      } else pick(f);
                    }}
                  />
                </label>
              </section>
              <section className="box51">
                <h2>
                  <i>3</i>
                  {t(
                    'Consent and submit',
                    'सहमति और आवेदन',
                    'Permission aur submit',
                  )}
                </h2>
                <label className="vf-consent">
                  <input key={preview} type="checkbox" required />
                  {t(
                    'I agree to share this proof privately with the admin for review.',
                    'मैं जाँच के लिए यह प्रमाण निजी रूप से एडमिन को भेजने के लिए सहमत हूँ।',
                    'Main review ke liye admin ko privately proof share karne ki permission deta hoon.',
                  )}
                </label>
                {err && <p role="alert">{err}</p>}
                <button className="gold51">
                  {busy
                    ? t('Submitting…', 'भेज रहे हैं…', 'Bhej rahe hain…')
                    : t(
                        'Submit for approval',
                        'स्वीकृति के लिए भेजें',
                        'Approval ke liye bhejein',
                      )}
                  <ArrowRight size={17} />
                </button>
              </section>
            </fieldset>
          </form>
        ) : (
          <section className="box51 vf-track">
            <h2>
              <ClipboardList />
              {t('Application status', 'आवेदन की स्थिति', 'Application status')}
            </h2>
            <small>
              {t('Reference', 'संदर्भ', 'Reference')} · SB-{photoCode}
            </small>
            {(pending || approved) && (
              <ol>
                <li>
                  <Check />
                  {t(
                    'Application received',
                    'आवेदन मिल गया',
                    'Application mil gayi',
                  )}
                </li>
                <li>
                  {approved ? <Check /> : <Clock3 />}
                  {approved
                    ? t('Review complete', 'जाँच पूरी हुई', 'Review complete')
                    : t(
                        'Waiting for admin review',
                        'एडमिन की जाँच बाकी है',
                        'Admin review pending hai',
                      )}
                </li>
                <li className={pending ? 'vf-next' : ''}>
                  {approved ? <FileCheck2 /> : <LockKeyhole />}
                  {approved
                    ? title
                    : t(
                        'Decision will appear here',
                        'निर्णय यहीं दिखेगा',
                        'Decision yahin dikhega',
                      )}
                </li>
              </ol>
            )}
            {pending && (
              <p>
                {t(
                  'This screen refreshes every minute while online.',
                  'ऑनलाइन रहने पर हर मिनट स्थिति अपडेट होगी।',
                  'Online rehne par har minute status update hoga.',
                )}
              </p>
            )}
            <button
              className="gold51"
              disabled={checking}
              onClick={() => void check()}
            >
              <RefreshCw size={17} className={checking ? 'animate-spin' : ''} />
              {checking
                ? t('Checking…', 'जाँच जारी…', 'Check ho raha hai…')
                : t('Check status', 'स्थिति जाँचें', 'Status check karein')}
            </button>
            {checked > 0 && (
              <small role="status">
                {t('Last checked', 'पिछली जाँच', 'Last check')} ·{' '}
                {formatDateTimeIST(new Date(checked).toISOString())} IST
              </small>
            )}
          </section>
        )}
        {failed && (
          <p role="alert">
            {t(
              'Could not refresh. Check your connection.',
              'स्थिति अपडेट नहीं हुई। इंटरनेट जाँचें।',
              'Status update nahi hua. Internet check karein.',
            )}
          </p>
        )}
        {canEnter && (
          <Link className="navy51" to="/">
            {t('Open dashboard', 'डैशबोर्ड खोलें', 'Dashboard kholein')}
            <ArrowRight size={17} />
          </Link>
        )}
        <Link to="/profile">
          <UserRoundPen size={17} />
          {t('Edit profile', 'प्रोफ़ाइल बदलें', 'Profile edit karein')}
        </Link>
        <details>
          <summary>
            <MessageCircle size={19} />
            {t('Inbox & support', 'संदेश और सहायता', 'Inbox aur support')} ·{' '}
            {me.messages.length}
            <ChevronRight size={18} />
          </summary>
          <Support />
        </details>
        <button className="vf-out" onClick={() => void signOut()}>
          <LogOut size={16} />
          {t('Sign out', 'साइन आउट', 'Sign out')}
        </button>
      </div>
    </main>
  );
}
function Support() {
  const { lang } = usePreferences();
  const [sending, send] = useState(false);
  const { me, refresh } = useAccess();
  const [value, set] = useState(''),
    [info, msg] = useState('');
  return (
    <section className="box51">
      <h2>
        <Icon name="message" />
        {lang === 'hi' ? 'संदेश और सहायता' : 'Inbox & support'}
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
        aria-label="Support message"
        placeholder={
          lang === 'hi'
            ? 'अपनी समस्या लिखें। PIN या पासवर्ड न भेजें।'
            : 'Describe the issue. Never send PINs or passwords.'
        }
      />
      <button
        disabled={sending || value.trim().length < 3}
        onClick={() => (
          send(true),
          void portal('support', { value })
            .then(() => {
              set('');
              msg('Sent');
              return refresh();
            })
            .catch((e) => msg(e.message))
            .finally(() => send(false))
        )}
      >
        {lang === 'hi' ? 'सहायता के लिए भेजें' : 'Contact support'}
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
