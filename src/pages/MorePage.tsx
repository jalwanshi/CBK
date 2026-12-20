import {AdminLink} from '../components/Access';
import { useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookingsIcon,
  CarIcon,
  ChevronRightIcon,
  LogoutIcon,
  RouteIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from '../components/Icons';
import { Page } from '../components/Page';
import { PreferenceButtons } from '../components/PreferenceButtons';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';

interface ManageLink {
  to: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

export function MorePage() {
  const { user, profile, signOut } = useAuth();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const manageLinks: ManageLink[] = [
    {to:"/online",title:"Online bookings",description:"My website, QR and UPI verification",icon:RouteIcon},
    {
      to: '/bills',
      title: t.bill.billsList.title,
      description: t.bill.billsList.subtitle,
      icon: BookingsIcon,
    },
    {
      to: '/accounts',
      title: t.accounts.title,
      description: t.more.accountsDesc,
      icon: WalletIcon,
    },
    {
      to: '/vehicles',
      title: t.vehicles.title,
      description: t.more.vehiclesDesc,
      icon: CarIcon,
    },
    {
      to: '/customers',
      title: t.customers.title,
      description: t.more.customersDesc,
      icon: UsersIcon,
    },
    {
      to: '/routes',
      title: t.routes.title,
      description: t.more.routesDesc,
      icon: RouteIcon,
    },
    {
      to: '/settings',
      title: t.settings.title,
      description: t.more.settingsDesc,
      icon: SettingsIcon,
    },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <Page title={t.pages.more.title} subtitle={t.pages.more.subtitle}><AdminLink/>
      {/* Business Modules */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-muted)]">
          {t.more.manageTitle}
        </h2>
        <div className="grid gap-3">
          {manageLinks.map(({ to, title, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-[64px] min-w-0 items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] transition-all duration-150 hover:border-[var(--accent)] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)]">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="break-words text-base leading-snug font-bold text-[var(--text)]">
                    {title}
                  </p>
                  <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                    {description}
                  </p>
                </div>
              </div>
              <ChevronRightIcon className="h-5 w-5 shrink-0 text-[var(--accent)]" />
            </Link>
          ))}
        </div>
      </section>

      {/* Owner Profile Summary */}
      <section
        className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-[var(--on-primary)]">
              <UserIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2 className="break-words text-base leading-snug font-bold text-[var(--text)]">
                {profile?.business_name || t.more.profileLink}
              </h2>
              <p className="break-words text-sm leading-snug text-[var(--text)] opacity-85">
                {[profile?.full_name, profile?.phone].filter(Boolean).join(' · ')}
              </p>
              <p className="break-words text-xs leading-snug text-[var(--text-muted)]">
                {[profile?.garage_location, user?.email].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <Link
            to="/profile"
            className="inline-flex min-h-[var(--btn-height-compact)] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)] px-4 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            {t.more.editProfile}
          </Link>
        </div>
      </section>

      {/* Preferences */}
      <section
        className="space-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="text-sm font-semibold text-[var(--text)]">
          {t.more.preferencesTitle}
        </h2>
        <PreferenceButtons layout="sidebar" />
      </section>

      {/* Logout */}
      <section
        className="rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)]"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="mb-3 text-sm font-semibold text-[var(--text)]">
          {t.more.accountTitle}
        </h2>
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="flex min-h-[var(--btn-height)] w-full items-center justify-center gap-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 text-sm font-semibold text-[var(--danger)] transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--danger)] disabled:opacity-60"
        >
          <LogoutIcon className="h-5 w-5" />
          <span>{loggingOut ? t.auth.loggingOut : t.auth.logout}</span>
        </button>
      </section>
    </Page>
  );
}
