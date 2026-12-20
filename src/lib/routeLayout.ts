import type { TabId, TranslationBundle } from '../i18n/translations';

export type RouteLevel = 'tab' | 'detail';

export interface RouteLayoutConfig {
  level: RouteLevel;
  activeTab: TabId;
  showBottomNav: boolean;
  showFab: boolean;
  backTo: string | null;
  title: string;
}

/**
 * Single source of truth for shell navigation levels across all AppShell routes.
 * Main tabs show BottomNav + FAB. Detail and form screens show a TopBar back button
 * and hide BottomNav + FAB so sticky action bars sit cleanly above the safe area.
 */
export function resolveRouteLayout(rawPathname: string, t: TranslationBundle): RouteLayoutConfig {
  const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname || '/';

  // Dev shell harness (only reachable in dev mode)
  if (pathname === '/dev-shell') {
    return {
      level: 'tab',
      activeTab: 'home',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: 'Shell Preview (Tab)',
    };
  }
  if (pathname === '/dev-shell/tab2') {
    return {
      level: 'tab',
      activeTab: 'bookings',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: 'Shell Preview (Tab 2)',
    };
  }
  if (pathname.startsWith('/dev-shell/')) {
    return {
      level: 'detail',
      activeTab: 'home',
      showBottomNav: false,
      showFab: false,
      backTo: '/dev-shell',
      title: 'Shell Preview (Detail)',
    };
  }

  if(pathname==="/online")return {level:"detail",activeTab:"more",showBottomNav:false,showFab:false,backTo:"/more",title:"Online bookings"};
  // Main 5 Tabs
  if (pathname === '/') {
    return {
      level: 'tab',
      activeTab: 'home',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: t.pages.home.title,
    };
  }
  if (pathname === '/bookings') {
    return {
      level: 'tab',
      activeTab: 'bookings',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: t.pages.bookings.title,
    };
  }
  if (pathname === '/calendar') {
    return {
      level: 'tab',
      activeTab: 'calendar',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: t.pages.calendar.title,
    };
  }
  if (pathname === '/bills') {
    return {
      level: 'tab',
      activeTab: 'bills',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: t.bill.billsList.title,
    };
  }
  if (pathname === '/admin')
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: 'Super Admin',
    };
  if (pathname === '/more') {
    return {
      level: 'tab',
      activeTab: 'more',
      showBottomNav: true,
      showFab: true,
      backTo: null,
      title: t.pages.more.title,
    };
  }

  // Bookings detail & form stack
  if (pathname === '/bookings/new') {
    return {
      level: 'detail',
      activeTab: 'bookings',
      showBottomNav: false,
      showFab: false,
      backTo: '/bookings',
      title: t.bookings.newTitle,
    };
  }
  const bookingSubMatch = pathname.match(/^\/bookings\/([^/]+)\/(edit|settle|bill)$/);
  if (bookingSubMatch) {
    const [, bookingId, sub] = bookingSubMatch;
    if (sub === 'edit') {
      return {
        level: 'detail',
        activeTab: 'bookings',
        showBottomNav: false,
        showFab: false,
        backTo: `/bookings/${bookingId}`,
        title: t.bookings.editTitle,
      };
    }
    if (sub === 'settle') {
      return {
        level: 'detail',
        activeTab: 'bookings',
        showBottomNav: false,
        showFab: false,
        backTo: `/bookings/${bookingId}`,
        title: t.settlement.title,
      };
    }
    return {
      level: 'detail',
      activeTab: 'bills',
      showBottomNav: false,
      showFab: false,
      backTo: `/bookings/${bookingId}`,
      title: t.bill.title,
    };
  }
  if (pathname.startsWith('/bookings/')) {
    return {
      level: 'detail',
      activeTab: 'bookings',
      showBottomNav: false,
      showFab: false,
      backTo: '/bookings',
      title: t.pages.bookings.title,
    };
  }

  // Individual bill detail
  if (pathname.startsWith('/bills/')) {
    return {
      level: 'detail',
      activeTab: 'bills',
      showBottomNav: false,
      showFab: false,
      backTo: '/bills',
      title: t.bill.title,
    };
  }

  // More sub-screens
  if (pathname.startsWith('/vehicles')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.vehicles.title,
    };
  }
  if (pathname.startsWith('/customers')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.customers.title,
    };
  }
  if (pathname.startsWith('/routes')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.routes.title,
    };
  }
  if (pathname.startsWith('/accounts')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.accounts.title,
    };
  }
  if (pathname.startsWith('/profile')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.profile.title,
    };
  }
  if (pathname.startsWith('/settings')) {
    return {
      level: 'detail',
      activeTab: 'more',
      showBottomNav: false,
      showFab: false,
      backTo: '/more',
      title: t.settings.title,
    };
  }

  return {
    level: 'tab',
    activeTab: 'home',
    showBottomNav: true,
    showFab: true,
    backTo: null,
    title: t.appName,
  };
}
