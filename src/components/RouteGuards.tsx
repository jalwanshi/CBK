import { AccessGate } from './Access';
import { OwnerSession } from './OwnerSession';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { diagnoseAuthError } from '../lib/authErrors';
import { isSupabaseConfigured } from '../lib/supabase';
import { BrandIcon } from './BrandLogo';
import { ErrorState } from './StateView';

export function FullScreenSplash({ label }: { label?: string }) {
  return (
    <div className="journey-splash flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-[#071426] via-[#0B1F3A] to-[#11294B] px-6 text-white">
      <div className="flex flex-col items-center gap-4 text-center">
        <BrandIcon className="h-16 w-16 rounded-2xl shadow-lg ring-2 ring-[#DDAA45]/40" />
        <p className="font-heading text-xl font-bold tracking-tight text-white">SafarBook</p>
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/15">
          <div className="sb-splash h-full w-1/2 rounded-full bg-[#DDAA45]" />
        </div>
        {label ? <p className="text-xs font-medium text-slate-300">{label}</p> : null}
      </div>
    </div>
  );
}

function FullScreenCenter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-8">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}

export function PublicOnlyRoute() {
  const { session, authLoading } = useAuth();
  const { t } = usePreferences();

  if (authLoading) {
    return <FullScreenSplash label={t.auth.checkingSession} />;
  }

  if (isSupabaseConfigured && session) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export function RequireAuth() {
  const { session, authLoading } = useAuth();
  const { t } = usePreferences();
  const location = useLocation();

  if (!isSupabaseConfigured) {
    return <Navigate to="/login" replace />;
  }

  if (authLoading) {
    return <FullScreenSplash label={t.auth.checkingSession} />;
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return (
    <AccessGate key={session.user.id}>
      <OwnerSession />
    </AccessGate>
  );
}

export function RequireProfile() {
  const { profileLoading, profileError, isProfileComplete, refreshProfile, signOut } = useAuth();
  const { t } = usePreferences();

  if (profileLoading) {
    return <FullScreenSplash label={t.profile.loading} />;
  }

  if (profileError) {
    const diagnosed = diagnoseAuthError(profileError);
    return (
      <FullScreenCenter>
        <div className="space-y-4">
          <ErrorState
            message={`${profileError} — ${t.auth.hints[diagnosed.hintKey]}`}
            onRetry={() => void refreshProfile()}
          />
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-sunken)]"
          >
            {t.auth.logout}
          </button>
        </div>
      </FullScreenCenter>
    );
  }

  if (!isProfileComplete) {
    return <Navigate to="/profile" replace state={{ onboarding: true }} />;
  }

  return <Outlet />;
}
