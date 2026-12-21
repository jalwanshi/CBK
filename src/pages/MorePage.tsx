import { workspaceCopy } from '../i18n/translations';
import { Icon as SymbolIcon } from '../components/Icon';
import { AdminLink } from '../components/Access';
import { useState, type ComponentType } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookingsIcon,
  CarIcon,
  ChevronRightIcon,
  LogoutIcon,
  RouteIcon,
  SettingsIcon,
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
  const { t, lang } = usePreferences();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const manageLinks: ManageLink[] = [
    {
      to: '/online',
      title: workspaceCopy[lang].online,
      description: workspaceCopy[lang].site,
      icon: RouteIcon,
    },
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
    <Page title={t.pages.more.title} className="more52">
      <Link className="identity52" to="/profile">
        <span>
          {(profile?.business_name || profile?.full_name || 'SB')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join('')
            .toUpperCase()}
        </span>
        <div>
          <small>{t.more.editProfile}</small>
          <h2>{profile?.business_name || t.more.profileLink}</h2>
          <p>
            {[profile?.full_name, profile?.phone].filter(Boolean).join(' · ')}
          </p>
          <p>
            {[profile?.garage_location, user?.email]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <ChevronRightIcon className="size-5" />
      </Link>
      <AdminLink />
      {/* Business Modules */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-muted)]">
          {t.more.manageTitle}
        </h2>
        <div className="tiles52">
          {manageLinks.map(({ to, title, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-[64px] min-w-0 items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-[var(--surface)] p-[var(--card-padding)] transition-all duration-150 hover:border-[var(--accent)] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              style={{ boxShadow: 'var(--shadow-sm)' }}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)]">
                  {to === '/online' ? (
                    <SymbolIcon name="qrCode" size={24} />
                  ) : (
                    <Icon className="h-6 w-6" />
                  )}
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
