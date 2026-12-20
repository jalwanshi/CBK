import {mobileText} from '../i18n/translations';
import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { usePreferences } from '../context/PreferencesContext';
import type { TabId } from '../i18n/translations';
import type { IconName } from '../lib/iconMap';
import { Icon } from './Icon';

export interface NavItemConfig {
  id: TabId;
  to: string;
  icon: IconName;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', to: '/', icon: 'home' },
  { id: 'bookings', to: '/bookings', icon: 'bookings' },
  { id: 'calendar', to: '/calendar', icon: 'calendar' },
  { id: 'bills', to: '/bills', icon: 'bills' },
  { id: 'more', to: '/more', icon: 'more' },
];

const MOBILE_LEFT_TABS: NavItemConfig[] = [
  { id: 'home', to: '/', icon: 'home' },
  { id: 'bookings', to: '/bookings', icon: 'bookings' },
];

const MOBILE_RIGHT_TABS: NavItemConfig[] = [
  { id: 'calendar', to: '/calendar', icon: 'calendar' },
  { id: 'more', to: '/more', icon: 'more' },
];

export interface BottomNavProps {
  activeTab: TabId;
  pendingCount?: number;
}

/**
 * Grounded mobile bottom dock (<840px) with 4 primary tabs + raised center Gold '+' trigger.
 * Uses pure CSS active states + bottom accent underline for zero-lag native taps.
 */
export function BottomNav({ activeTab, pendingCount = 0 }: BottomNavProps) {
  const { t,lang } = usePreferences();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [fabOpen, setFabOpen] = useState(false);

  useEffect(() => {
    setFabOpen(false);
  }, [pathname]);

  useEffect(()=>{
    if(!fabOpen)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){setFabOpen(false);document.querySelector<HTMLButtonElement>('[data-testid=mobile-fab]')?.focus()}};
    window.addEventListener('keydown',close);
    return ()=>window.removeEventListener('keydown',close)
  },[fabOpen])
  function renderTabLink({ id, to, icon }: NavItemConfig) {
    const active =
      activeTab === id || (id === 'more' && activeTab === 'bills');

    return (
      <NavLink
        data-current={active}
        key={id}
        to={to}
        end={to === '/'}
        className={`relative flex min-h-[48px] min-w-0 select-none flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[clamp(0.625rem,2.7vw,0.6875rem)] transition-colors duration-100 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
          active
            ? 'font-bold text-[#9A6708] dark:text-[var(--accent)]'
            : 'font-medium text-[var(--text-muted)] hover:text-[var(--text)]'
        }`}
      >
        <span className="relative flex items-center justify-center">
          <Icon
            name={icon}
            size={20}
            className={
              active ? 'text-[#9A6708] dark:text-[var(--accent)]' : ''
            }
          />
          {id === 'bookings' && pendingCount > 0 ? (
            <span
              aria-label={`${pendingCount} pending`}
              className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)]"
            />
          ) : null}
        </span>
        <span className="max-w-full break-words text-center leading-tight">{t.nav[id]}</span>
        <span
          aria-hidden="true"
          className={`mt-0.5 h-[3px] w-7 rounded-full transition-opacity ${
            active ? 'bg-[var(--accent)] opacity-100' : 'opacity-0'
          }`}
        />
      </NavLink>
    );
  }

  return (
    <nav
      data-testid="bottom-nav"
      aria-label={t.controls.primaryNavAria}
      className="relative z-[var(--z-nav)] flex h-[calc(var(--bottomnav-height)+var(--bottomnav-safe-pb))] w-full shrink-0 items-start justify-center rounded-t-[20px] border-t border-[var(--border)] bg-[var(--surface)] px-2 pt-1.5 pb-[var(--bottomnav-safe-pb)] shadow-[var(--shadow-md)] min-[840px]:hidden print:hidden"
    >
      {/* Center '+' Quick Menu Popup */}
      <AnimatePresence>
        {fabOpen ? (
          <>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion?0:0.14 }}
              onClick={() => setFabOpen(false)}
              className="fixed inset-0 z-0 bg-[#061121]/45"
            />
            <m.div
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: reduceMotion?0:0.18, ease: [0.16, 1, 0.3, 1] }}
              className="fixed bottom-[calc(var(--bottomnav-height)+var(--bottomnav-safe-pb)+20px)] left-1/2 z-20 flex w-[min(14.5rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-2 shadow-[var(--shadow-lg)]"
            >
              <button
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  navigate('/bookings/new');
                }}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-[var(--accent)] px-3 text-sm font-bold text-[var(--on-accent)] transition-transform active:scale-[0.98]"
              >
                <Icon name="plus" size={18} />
                <span>{t.fab.newBooking}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  navigate('/bookings?status=pending');
                }}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[var(--text)] transition-transform active:scale-[0.98] hover:bg-[var(--surface-sunken)]"
              >
                <Icon name="wallet" size={18} className="text-[var(--success)]" />
                <span>{t.fab.addPayment}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFabOpen(false);
                  navigate('/vehicles');
                }}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[var(--text)] transition-transform active:scale-[0.98] hover:bg-[var(--surface-sunken)]"
              >
                <Icon name="car" size={18} className="text-[var(--info)]" />
                <span>{t.fab.addVehicle}</span>
              </button>
            </m.div>
          </>
        ) : null}
      </AnimatePresence>

      <div className="relative z-10 grid w-full max-w-lg grid-cols-5 items-end gap-1">
        <span aria-hidden="true" className="dock-rail" style={{transform:'translateX('+({home:0,bookings:100,calendar:300,bills:400,more:400}[activeTab])+'%)'}}/>
        {MOBILE_LEFT_TABS.map(renderTabLink)}

        {/* Center Floating Gold '+' Button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            data-testid="mobile-fab"
            onClick={() => setFabOpen((v) => !v)}
            aria-expanded={fabOpen}
            aria-label={t.fab.bookingTrigger}
            className="-mt-6 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-[var(--shadow-lg)] ring-4 ring-[var(--bg)] transition-transform duration-150 active:scale-[0.94] hover:bg-[var(--accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <span className="plus-mark"><Icon name="plus" size={20}/></span><small>{mobileText(lang)('new')}</small>
          </button>
        </div>

        {MOBILE_RIGHT_TABS.map(renderTabLink)}
      </div>
    </nav>
  );
}
