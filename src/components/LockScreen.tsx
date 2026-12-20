import { useEffect, useRef, useState } from 'react';
import {
  Delete,
  Sun,
  Moon,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import './lock.css';

// A display hint only. Never use it to grant access.
export function pinHint(uid: string, enabled?: boolean) {
  const key = 'sb.pin-ui.' + uid;
  try {
    if (enabled === true) localStorage.setItem(key, '1');
    if (enabled === false) localStorage.removeItem(key);
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function Mark() {
  const { theme } = usePreferences();
  return (
    <img
      className="sb-lock-brand"
      alt="SafarBook"
      src={`/brand/generated/logo-${theme}.png`}
      width="180"
      height="40"
    />
  );
}
export function Launch({ label }: { label?: string }) {
  return (
    <main
      className="sb-vault"
      role="status"
      aria-label={label || 'Loading SafarBook'}
    >
      <div className="sb-boot">
        <Mark />
        <div />
      </div>
    </main>
  );
}
export function LockScreen({
  ready,
  verify,
  onUnlock,
}: {
  ready: boolean;
  verify: (pin: string) => Promise<void>;
  onUnlock: () => void;
}) {
  const { user, signInWithGoogle, signOut } = useAuth();
  const { lang, theme, setTheme } = usePreferences();
  const hi = lang === 'hi';
  const [value, set] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const running = useRef(false),
    generation = useRef(0);
  function press(key: string) {
    if (running.current) return;
    fail('');
    set((old) =>
      key === 'Backspace' ? old.slice(0, -1) : (old + key).slice(0, 4),
    );
  }
  useEffect(() => {
    function clear() {
      generation.current++;
      set('');
      fail('');
    }
    function hide() {
      if (document.hidden) clear();
    }
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (/^\d$/.test(e.key) || e.key === 'Backspace') {
        e.preventDefault();
        press(e.key);
      }
    }
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', key);
    return () => {
      generation.current++;
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', key);
    };
  }, []);
  useEffect(() => {
    if (!ready || value.length !== 4 || running.current || document.hidden)
      return;
    const id = generation.current;
    running.current = true;
    wait(true);
    void verify(value)
      .then(() => {
        if (id === generation.current && !document.hidden) onUnlock();
      })
      .catch((e) => {
        if (id === generation.current)
          fail(
            e.message === 'Incorrect MPIN'
              ? hi
                ? 'गलत MPIN, फिर कोशिश करें'
                : 'Incorrect MPIN. Try again.'
              : e.message === 'Try again after 15 minutes'
                ? hi
                  ? '15 मिनट बाद कोशिश करें'
                  : e.message
                : hi
                  ? 'इंटरनेट जाँचें और फिर कोशिश करें'
                  : 'Check your connection and try again.',
          );
      })
      .finally(() => {
        running.current = false;
        wait(false);
        set('');
      });
  }, [ready, value, verify, onUnlock]);
  async function recover() {
    if (
      !ready ||
      busy ||
      !user ||
      !window.confirm(
        hi
          ? 'MPIN हटाने के लिए उसी Google खाते से पुष्टि करें?'
          : 'Verify with the same Google account to remove your MPIN?',
      )
    )
      return;
    set('');
    try {
      sessionStorage.setItem(
        'recover51',
        JSON.stringify({ uid: user.id, time: Date.now() }),
      );
      await signInWithGoogle();
    } catch {
      sessionStorage.removeItem('recover51');
      fail('Google sign-in unavailable');
    }
  }
  return (
    <main className="sb-vault">
      <section className="sb-keybox">
        <div className="sb-lock-top">
          <Mark />
          <button
            type="button"
            className="sb-mode"
            aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
        <div className="sb-seal">
          <LockKeyhole size={28} strokeWidth={1.7} />
          <ShieldCheck size={20} />
        </div>
        <h1>
          {hi
            ? 'MPIN दर्ज करें'
            : lang === 'hinglish'
              ? 'MPIN daalein'
              : 'Enter your MPIN'}
        </h1>
        <div className="sb-beads" aria-label={value.length + ' / 4'} role="img">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} data-filled={value.length > i} />
          ))}
        </div>
        <p role="status" className={error ? 'sb-warn' : ''}>
          {error ||
            (busy || value.length === 4 ? (
              <>
                <LoaderCircle size={16} />
                {hi ? 'पुष्टि हो रही है…' : 'Verifying…'}
              </>
            ) : null)}
        </p>
        <div className="sb-numbers">
          {[
            '1',
            '2',
            '3',
            '4',
            '5',
            '6',
            '7',
            '8',
            '9',
            '',
            '0',
            'Backspace',
          ].map((k) =>
            !k ? (
              <span key="blank" />
            ) : (
              <button
                key={k}
                disabled={busy}
                aria-label={
                  k === 'Backspace'
                    ? hi
                      ? 'अंतिम अंक हटाएँ'
                      : 'Delete last digit'
                    : k
                }
                onClick={() => press(k)}
              >
                {k === 'Backspace' ? <Delete size={24} /> : k}
              </button>
            ),
          )}
        </div>
        <button
          className="sb-forgot"
          disabled={!ready || busy}
          onClick={() => void recover()}
        >
          {hi
            ? 'MPIN भूल गए? Google से पुष्टि करें'
            : 'Forgot MPIN? Verify with Google'}
        </button>
        <button
          className="sb-exit"
          disabled={busy}
          onClick={() => void signOut()}
        >
          <LogOut size={16} />
          {hi ? 'साइन आउट' : 'Sign out'}
        </button>
      </section>
    </main>
  );
}
