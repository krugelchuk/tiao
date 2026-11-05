import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  MapPin,
  ArrowUpRight,
  Search,
  CalendarDays,
  UserRound,
  Coins,
  LayoutDashboard,
  SlidersHorizontal,
  UsersRound,
  CreditCard,
  Gift,
  Settings,
  LogOut,
  Menu,
  X,
  Sparkles,
  Scissors,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "../store";
import { api } from "../services/api";
import { useAsync } from "../lib/useAsync";
import { Toast } from "./ui";
export function Layout() {
  const user = useApp((s) => s.user),
    logout = useApp((s) => s.logout),
    [menu, setMenu] = useState(false),
    navigate = useNavigate();
  const home =
    user?.role === "business"
      ? "/dashboard"
      : user?.role === "master"
        ? "/master"
        : "/me";
  const nav =
    user?.role === "business"
      ? [
          ["/dashboard", "Обзор"],
          ["/dashboard/calendar", "Расписание"],
          ["/dashboard/team", "Команда"],
        ]
      : user?.role === "master"
        ? [
            ["/master", "Моё расписание"],
            ["/search?view=map", "Карта"],
          ]
        : [
            ["/search", "Найти услугу"],
            ["/search?view=map", "Карта"],
            ["/assistant", "Помощник"],
          ];
  async function exit() {
    try {
      await logout();
      navigate("/");
    } catch {
      /* toast handled by store */
    }
  }
  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <Link to="/" className="logo" aria-label="TIAO — главная">
            TIAO<span>●</span>
          </Link>
          <span className="header-divider" />
          <span className="city">
            <MapPin size={16} />
            Астана
          </span>
          <nav className="desktop-nav">
            {nav.map(([url, label]) => (
              <NavLink end to={url} key={label}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="header-right">
            {!user && (
              <Link className="business-link" to="/business/onboarding">
                Для бизнеса
                <ArrowUpRight size={16} />
              </Link>
            )}
            {user?.role === "client" && (
              <Link className="business-link" to="/me/wallet">
                <Coins size={17} />
                Кошелёк
              </Link>
            )}
            <Link className="login-link" to={user ? home : "/login"}>
              <UserRound size={16} />
              {user ? user.name.split(" ")[0] : "Войти"}
            </Link>
            {user && (
              <button
                className="icon-btn"
                onClick={exit}
                aria-label="Выйти из аккаунта"
              >
                <LogOut size={18} />
              </button>
            )}
            <button
              className="menu-button icon-btn"
              onClick={() => setMenu(!menu)}
              aria-expanded={menu}
              aria-label="Меню"
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <nav className="mobile-menu" onClick={() => setMenu(false)}>
            {nav.map(([url, label]) => (
              <Link key={label} to={url}>
                {label}
              </Link>
            ))}
            {user?.role === "client" && (
              <>
                <Link to="/me/bookings">Мои записи</Link>
                <Link to="/me/wallet">Кошелёк</Link>
              </>
            )}
          </nav>
        )}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container footer-top">
          <div>
            <Link className="logo" to="/">
              TIAO<span>●</span>
            </Link>
            <p>Найдите своё место. Сохраните своё время.</p>
          </div>
          <div className="footer-links">
            <Link to="/search?view=map">Карта Астаны</Link>
            <Link to="/assistant">Помощник</Link>
            <Link to="/login">Три кабинета</Link>
          </div>
          <span className="footer-location">
            <MapPin size={15} />
            Астана, Казахстан
          </span>
        </div>
        <div className="container footer-bottom">
          <span>© 2026 TIAO</span>
          <span>Сервисы рядом. Время для себя.</span>
        </div>
      </footer>
      <nav className="bottom-nav">
        {user?.role === "business" ? (
          <>
            <NavLink to="/dashboard" end>
              <LayoutDashboard size={20} />
              Обзор
            </NavLink>
            <NavLink to="/dashboard/calendar">
              <CalendarDays size={20} />
              Записи
            </NavLink>
            <NavLink to="/dashboard/team">
              <UsersRound size={20} />
              Команда
            </NavLink>
            <NavLink to="/dashboard/settings">
              <Settings size={20} />
              Профиль
            </NavLink>
          </>
        ) : user?.role === "master" ? (
          <>
            <NavLink to="/master">
              <Scissors size={20} />
              Расписание
            </NavLink>
            <NavLink to="/search">
              <Search size={20} />
              Каталог
            </NavLink>
            <NavLink to="/assistant">
              <Sparkles size={20} />
              Помощник
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/search">
              <Search size={20} />
              Поиск
            </NavLink>
            <NavLink to="/me/bookings">
              <CalendarDays size={20} />
              Записи
            </NavLink>
            <NavLink to="/me/wallet">
              <Coins size={20} />
              Кошелёк
            </NavLink>
            <NavLink to="/me" end>
              <UserRound size={20} />
              Профиль
            </NavLink>
          </>
        )}
      </nav>
      <Toast />
    </>
  );
}
const dashboardLinks = [
  ["/dashboard", "Обзор", LayoutDashboard],
  ["/dashboard/calendar", "Расписание", CalendarDays],
  ["/dashboard/services", "Услуги и мастера", SlidersHorizontal],
  ["/dashboard/team", "Команда", UsersRound],
  ["/dashboard/clients", "Клиенты", UserRound],
  ["/dashboard/billing", "Тарифы", CreditCard],
  ["/dashboard/referrals", "Приглашения", Gift],
  ["/dashboard/settings", "Настройки", Settings],
] as const;
export function DashboardLayout() {
  const user = useApp((s) => s.user),
    resource = useAsync(api.businesses);
  const business = resource.data?.find((b) => b.id === user?.businessId);
  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="workspace-brand">
          <div className="workspace-icon">
            {business?.name.slice(0, 2).toUpperCase() || "T"}
          </div>
          <div>
            <b>{business?.name || "Ваш бизнес"}</b>
            <small>Пространство владельца</small>
          </div>
        </div>
        <nav>
          {dashboardLinks.map(([url, label, Icon], i) => (
            <NavLink end={i === 0} to={url} key={url}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="eyebrow">ВРЕМЯ РАБОТАЕТ НА ВАС</span>
          <b>
            Меньше неявок.
            <br />
            Больше заботы.
          </b>
          <Link to="/dashboard/team">
            Пригласить мастера
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </aside>
      <div className="dashboard-main">
        <Outlet />
      </div>
    </div>
  );
}
