import { lazy, Suspense } from 'react';

import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import {
  LazyMotion,
  domAnimation,
} from 'motion/react';

import { AppShell } from './components/AppShell';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';

import {
  FullScreenSplash,
  PublicOnlyRoute,
  RequireAuth,
  RequireProfile,
} from './components/RouteGuards';

import { AuthProvider } from './context/AuthContext';

import {
  PreferencesProvider,
} from './context/PreferencesContext';

import {
  ToastProvider,
} from './context/ToastContext';

/* =========================================
   LAZY LOADED PAGES
========================================= */

const AccountsPage = lazy(() =>
  import('./pages/AccountsPage').then((m) => ({
    default: m.AccountsPage,
  })),
);

const BillPage = lazy(() =>
  import('./pages/BillPage').then((m) => ({
    default: m.BillPage,
  })),
);

const BillsPage = lazy(() =>
  import('./pages/BillsPage').then((m) => ({
    default: m.BillsPage,
  })),
);

const BookingDetailPage = lazy(() =>
  import('./pages/BookingDetailPage').then((m) => ({
    default: m.BookingDetailPage,
  })),
);

const BookingFormPage = lazy(() =>
  import('./pages/BookingFormPage').then((m) => ({
    default: m.BookingFormPage,
  })),
);

const BookingsPage = lazy(() =>
  import('./pages/BookingsPage').then((m) => ({
    default: m.BookingsPage,
  })),
);

const CalendarPage = lazy(() =>
  import('./pages/CalendarPage').then((m) => ({
    default: m.CalendarPage,
  })),
);

const CustomersPage = lazy(() =>
  import('./pages/CustomersPage').then((m) => ({
    default: m.CustomersPage,
  })),
);

const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({
    default: m.HomePage,
  })),
);

const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({
    default: m.LoginPage,
  })),
);

const PublicBillPage = lazy(() =>
  import('./pages/PublicBillPage').then((m) => ({
    default: m.PublicBillPage,
  })),
);

/* =========================================
   PUBLIC BOOKING RECEIPT
========================================= */

const BookingReceiptPage = lazy(() =>
  import('./pages/BookingReceiptPage').then((m) => ({
    default: m.BookingReceiptPage,
  })),
);

const MorePage = lazy(() =>
  import('./pages/MorePage').then((m) => ({
    default: m.MorePage,
  })),
);

const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({
    default: m.ProfilePage,
  })),
);

const RoutesPage = lazy(() =>
  import('./pages/RoutesPage').then((m) => ({
    default: m.RoutesPage,
  })),
);

const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
);

const SettlementPage = lazy(() =>
  import('./pages/SettlementPage').then((m) => ({
    default: m.SettlementPage,
  })),
);

const VehiclesPage = lazy(() =>
  import('./pages/VehiclesPage').then((m) => ({
    default: m.VehiclesPage,
  })),
);

/* =========================================
   DEVELOPMENT PAGES
========================================= */

const StyleguidePage = import.meta.env.DEV
  ? lazy(() =>
    import('./pages/StyleguidePage').then((m) => ({
      default: m.StyleguidePage,
    })),
  )
  : null;

const DevShellPreviewPage = import.meta.env.DEV
  ? lazy(() =>
    import('./pages/DevShellPreviewPage').then((m) => ({
      default: m.DevShellPreviewPage,
    })),
  )
  : null;

/* =========================================
   PROFILE ROUTE
========================================= */

function ProfileRoute() {
  return (
    <AppShell>
      <ProfilePage />
    </AppShell>
  );
}

/* =========================================
   MAIN APPLICATION
========================================= */

export function App() {
  return (
    <PreferencesProvider>
      <LazyMotion features={domAnimation}>
        <ToastProvider>

          <PwaUpdatePrompt />

          <AuthProvider>
            <BrowserRouter>

              <Suspense fallback={<FullScreenSplash />}>

                <Routes>

                  {/* Public Invoice */}

                  <Route
                    path="/public-bill/:billId"
                    element={<PublicBillPage />}
                  />

                  {/* Public Booking Receipt */}

                  <Route
                    path="/receipt/:token"
                    element={<BookingReceiptPage />}
                  />

                  {/* Login */}

                  <Route element={<PublicOnlyRoute />}>
                    <Route
                      path="/login"
                      element={<LoginPage />}
                    />
                  </Route>

                  {/* Authenticated Routes */}

                  <Route element={<RequireAuth />}>

                    <Route
                      path="/profile"
                      element={<ProfileRoute />}
                    />

                    <Route element={<RequireProfile />}>

                      <Route element={<AppShell />}>

                        {/* Dashboard */}

                        <Route
                          path="/"
                          element={<HomePage />}
                        />

                        {/* Calendar */}

                        <Route
                          path="/calendar"
                          element={<CalendarPage />}
                        />

                        {/* Bookings */}

                        <Route
                          path="/bookings"
                          element={<BookingsPage />}
                        />

                        <Route
                          path="/bookings/new"
                          element={<BookingFormPage />}
                        />

                        <Route
                          path="/bookings/:id"
                          element={<BookingDetailPage />}
                        />

                        <Route
                          path="/bookings/:id/edit"
                          element={<BookingFormPage />}
                        />

                        <Route
                          path="/bookings/:id/settle"
                          element={<SettlementPage />}
                        />

                        <Route
                          path="/bookings/:id/bill"
                          element={<BillPage />}
                        />

                        {/* Invoices */}

                        <Route
                          path="/bills"
                          element={<BillsPage />}
                        />

                        <Route
                          path="/bills/:billId"
                          element={<BillPage />}
                        />

                        {/* More */}

                        <Route
                          path="/more"
                          element={<MorePage />}
                        />

                        {/* Accounts */}

                        <Route
                          path="/accounts"
                          element={<AccountsPage />}
                        />

                        {/* Vehicles */}

                        <Route
                          path="/vehicles"
                          element={<VehiclesPage />}
                        />

                        {/* Customers */}

                        <Route
                          path="/customers"
                          element={<CustomersPage />}
                        />

                        {/* Routes */}

                        <Route
                          path="/routes"
                          element={<RoutesPage />}
                        />

                        {/* Settings */}

                        <Route
                          path="/settings"
                          element={<SettingsPage />}
                        />

                      </Route>

                    </Route>

                  </Route>

                  {/* Development Routes */}

                  {import.meta.env.DEV && StyleguidePage ? (
                    <Route
                      path="/styleguide"
                      element={<StyleguidePage />}
                    />
                  ) : null}

                  {import.meta.env.DEV && DevShellPreviewPage ? (
                    <Route element={<AppShell />}>

                      <Route
                        path="/dev-shell"
                        element={<DevShellPreviewPage />}
                      />

                      <Route
                        path="/dev-shell/tab2"
                        element={<DevShellPreviewPage />}
                      />

                      <Route
                        path="/dev-shell/detail"
                        element={<DevShellPreviewPage />}
                      />

                    </Route>
                  ) : null}

                  {/* Fallback */}

                  <Route
                    path="*"
                    element={<Navigate to="/" replace />}
                  />

                </Routes>

              </Suspense>

            </BrowserRouter>
          </AuthProvider>

        </ToastProvider>
      </LazyMotion>
    </PreferencesProvider>
  );
}

export default App;