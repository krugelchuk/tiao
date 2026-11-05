import { copy } from "../i18n/ru";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  Outlet,
} from "react-router-dom";
import { useEffect } from "react";
import { Layout, DashboardLayout } from "../components/Layout";
import { Home } from "../pages/Home";
import { SearchPage } from "../features/search/SearchPage";
import { BusinessProfile } from "../pages/BusinessProfile";
import { Login } from "../pages/Login";
import { BookingPage } from "../features/booking/BookingPage";
import { MyBookings } from "../features/booking/MyBookings";
import { WalletPage } from "../features/wallet/WalletPage";
import { ReferralsPage } from "../features/referrals/ReferralsPage";
import { Profile } from "../pages/Profile";
import { DashboardPage } from "../features/dashboard/DashboardPage";
import { CalendarPage } from "../features/dashboard/CalendarPage";
import { ServicesPage } from "../features/dashboard/ServicesPage";
import { ClientsPage } from "../features/dashboard/ClientsPage";
import { BillingPage } from "../features/dashboard/BillingPage";
import { SettingsPage } from "../features/dashboard/SettingsPage";
import { Onboarding } from "../pages/Onboarding";
import { useApp } from "../store";
import type { Role } from "../types";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";
import { Assistant } from "../pages/Assistant";
import { MasterPortal } from "../pages/MasterPortal";
import { TeamPage } from "../features/dashboard/TeamPage";
function Protected({ role }: { role: Role }) {
  const user = useApp((s) => s.user);
  const location = useLocation();
  return user?.role === role ? (
    <Outlet />
  ) : (
    <Navigate to="/login" state={{ from: location.pathname }} replace />
  );
}
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
export function App() {
  const { ready, authError, bootstrap } = useApp();
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);
  if (!ready)
    return (
      <div className="app-loading">
        <span className="logo">
          TIAO<span>●</span>
        </span>
        <p>Подключаемся к вашему пространству…</p>
      </div>
    );
  if (authError)
    return (
      <div className="app-loading">
        <h1>Не удалось подключиться</h1>
        <p>{authError}</p>
        <button className="btn btn-primary" onClick={bootstrap}>
          Повторить
        </button>
      </div>
    );
  return (
    <BrowserRouter>
      <ScrollToTop />
      <a className="skip-link" href="#main">
        {copy.app_1}
      </a>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="login" element={<Login />} />
          <Route path="business/:id" element={<BusinessProfile />} />
          <Route element={<Protected role="master" />}>
            <Route path="master" element={<MasterPortal />} />
          </Route>
          <Route element={<Protected role="client" />}>
            <Route path="booking/:serviceId" element={<BookingPage />} />
            <Route path="me/bookings" element={<MyBookings />} />
            <Route path="me/wallet" element={<WalletPage />} />
            <Route path="me/referrals" element={<ReferralsPage />} />
            <Route path="me" element={<Profile />} />
          </Route>
          <Route element={<Protected role="business" />}>
            <Route path="business/onboarding" element={<Onboarding />} />
            <Route path="dashboard" element={<DashboardLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="services" element={<ServicesPage />} />
              <Route path="team" element={<TeamPage />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="billing" element={<BillingPage />} />
              <Route path="referrals" element={<ReferralsPage business />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route
            path="*"
            element={
              <div className="container page">
                <EmptyState title={copy.app_2} text={copy.app_3}>
                  <Link className="btn btn-primary" to="/">
                    {copy.app_4}
                  </Link>
                </EmptyState>
              </div>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
