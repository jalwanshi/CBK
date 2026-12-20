import { useEffect, useState } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { BottomSheet } from '../components/BottomSheet';
import { Icon } from '../components/Icon';
import { GoogleIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { diagnoseAuthError } from '../lib/authErrors';
import { isSupabaseConfigured, supabaseConfigIssue } from '../lib/supabase';

export function LoginPage() {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const { t, theme, lang, setLang } = usePreferences();
  const reduceMotion = useReducedMotion();
  const [submitting, setSubmitting] = useState(false);
  const [legalSheet, setLegalSheet] = useState<'terms' | 'privacy' | null>(null);

  const isDark = theme === 'dark';
  const diagnosed = authError ? diagnoseAuthError(authError) : null;
  const skipMotion = Boolean(reduceMotion);

  useEffect(() => {
    if (!submitting) return undefined;

    const resetSubmitting = () => setSubmitting(false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setSubmitting(false);
      }
    };

    const timer = window.setTimeout(resetSubmitting, 8000);
    window.addEventListener('pageshow', resetSubmitting);
    window.addEventListener('focus', resetSubmitting);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', resetSubmitting);
      window.removeEventListener('focus', resetSubmitting);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [submitting]);

  async function handleGoogleLogin() {
    if (submitting) return;
    clearAuthError();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch {
      setSubmitting(false);
    }
  }

  const bgImageSrc = isDark
    ? '/brand/generated/journey-dark.webp'
    : '/brand/generated/journey-light.webp';
  const logoSrc = isDark ? '/brand/generated/logo-dark.png' : '/brand/generated/logo-light.png';

  return (
    <div data-app-shell className="sb-auth login51">
      <main data-page-content className="page-scroll-container sb-auth-scroll">
        <div className="sb-layout">
          <div className="sb-art">
            <div className="tag51">
              <Icon name="route" />
              {lang === 'hi'
                ? 'हर सफ़र आपके साथ'
                : lang === 'hinglish'
                  ? 'Har safar, aapke saath'
                  : 'Your travel workspace'}
            </div>
            <div className="track51">
              <i />
              <i />
              <i />
            </div>
            <m.img
              initial={skipMotion ? false : { opacity: 0.5, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32 }}
              className="sb-photo"
              src={bgImageSrc}
              fetchPriority="high"
              alt=""
            />
          </div>
          <div className="sb-welcome">
            <div className="grip51" />
            <div className="sb-login-inner">
              <img src={logoSrc} alt={t.appName} className="sb-logo" />
              <div className="sb-intro">
                <h1>{t.auth.heroHeadline}</h1>
                <p>{t.auth.heroSubtext}</p>
              </div>
              {supabaseConfigIssue && (
                <details className="sb-diagnostic">
                  <summary>{t.auth.configTitle}</summary>
                  {t.auth.envIssues[supabaseConfigIssue]}
                </details>
              )}
              {diagnosed && (
                <p role="alert" className="sb-diagnostic">
                  {t.auth.hints[diagnosed.hintKey]}
                </p>
              )}
              <button
                type="button"
                className="sb-google"
                disabled={!isSupabaseConfigured || submitting}
                aria-busy={submitting}
                onClick={() => void handleGoogleLogin()}
              >
                <span className="sb-gmark">
                  {submitting ? (
                    <Icon name="refresh" size={20} className="animate-spin" />
                  ) : (
                    <GoogleIcon className="h-5 w-5" />
                  )}
                </span>
                <span>{submitting ? t.auth.redirectingToGoogle : t.auth.continueWithGoogle}</span>
                <Icon name="arrowRight" size={20} />
              </button>
              <div className="sb-langs" role="group" aria-label={t.controls.languageSectionLabel}>
                {(
                  [
                    ['en', t.controls.langEnglish],
                    ['hi', t.controls.langHindi],
                    ['hinglish', t.controls.langHinglish],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={lang === code}
                    onClick={() => setLang(code)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="trust51">
                <Icon name="shield" size={16} />
                {lang === 'hi'
                  ? 'सुरक्षित लॉगिन · पंजीकरण मुफ़्त'
                  : lang === 'hinglish'
                    ? 'Secure login · Registration free'
                    : 'Secure sign-in · Free registration'}
              </div>
              <div className="sb-legal">
                <button onClick={() => setLegalSheet('terms')}>{t.auth.termsLink}</button>
                <span aria-hidden="true">·</span>
                <button onClick={() => setLegalSheet('privacy')}>{t.auth.privacyLink}</button>
              </div>
            </div>
          </div>
        </div>
      </main>
      <BottomSheet
        open={legalSheet !== null}
        title={legalSheet === 'terms' ? t.auth.termsLink : t.auth.privacyLink}
        onClose={() => setLegalSheet(null)}
        size="sm"
      >
        <p className="text-body leading-relaxed text-[var(--text-muted)]">
          {legalSheet === 'terms' ? t.auth.termsBody : t.auth.privacyBody}
        </p>
      </BottomSheet>
    </div>
  );
}
