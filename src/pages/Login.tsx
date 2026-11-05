import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Scissors,
  Store,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "../store";
import { api } from "../services/api";
import { useAsync } from "../lib/useAsync";
import type { Role, User } from "../types";
export function Login() {
  const location = useLocation(),
    navigate = useNavigate(),
    login = useApp((s) => s.login);
  const [registering, setRegistering] = useState(false),
    [role, setRole] = useState<Role>("client");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const config = useAsync(api.config);
  const target = (user: User) => {
    const from = (location.state as { from?: string } | null)?.from;
    navigate(
      user.role === "business"
        ? "/dashboard"
        : user.role === "master"
          ? "/master"
          : from && /^\/(booking\/|me(?:\/|$)|search)/.test(from)
            ? from
            : "/search",
      { replace: true },
    );
  };
  async function demo(email: string) {
    setBusy(true);
    setError("");
    try {
      target(await login(email, "TiaoDemo2026!"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-card auth-expanded">
        <Link to="/" className="logo">
          TIAO<span>●</span>
        </Link>
        <div className="eyebrow mt-6">ВАШЕ ВРЕМЯ ИМЕЕТ ЗНАЧЕНИЕ</div>
        <h1>{registering ? "Создать аккаунт" : "С возвращением"}</h1>
        <p className="muted">
          Клиент, владелец и мастер — каждый в своём кабинете.
        </p>
        <div className="mode-switch">
          <button
            className={!registering ? "active" : ""}
            onClick={() => {
              setRegistering(false);
              setError("");
            }}
          >
            Вход
          </button>
          <button
            className={registering ? "active" : ""}
            onClick={() => {
              setRegistering(true);
              setError("");
            }}
          >
            Регистрация
          </button>
        </div>
        {registering && (
          <div className="role-picker">
            {(
              [
                ["client", "Клиент", UserRound],
                ["business", "Бизнес", Store],
                ["master", "Мастер", Scissors],
              ] as const
            ).map(([r, label, Icon]) => (
              <button
                type="button"
                key={r}
                className={role === r ? "selected" : ""}
                onClick={() => setRole(r)}
                aria-pressed={role === r}
              >
                <Icon size={20} />
                {label}
              </button>
            ))}
          </div>
        )}
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setBusy(true);
            const values = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const user = registering
                ? await api.register({ ...values, role })
                : await login(String(values.email), String(values.password));
              target(user);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {registering && (
            <label>
              Ваше имя
              <input
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={60}
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label>
            Пароль
            <input
              type="password"
              name="password"
              autoComplete={registering ? "new-password" : "current-password"}
              minLength={registering ? 10 : 1}
              maxLength={128}
              required
            />
            {registering && (
              <small className="muted">Не менее 10 символов</small>
            )}
          </label>
          {registering && role === "business" && (
            <>
              <label>
                Название салона
                <input
                  name="businessName"
                  required
                  minLength={2}
                  maxLength={100}
                />
              </label>
              <label>
                Адрес в Астане
                <input name="address" required minLength={5} maxLength={200} />
              </label>
            </>
          )}
          {registering && role === "master" && (
            <label>
              Код приглашения
              <input
                name="inviteCode"
                required
                minLength={20}
                maxLength={128}
              />
              <small className="muted">
                Владелец выдаёт код в разделе «Команда». Используйте почту из
                приглашения.
              </small>
            </label>
          )}
          {error && (
            <p className="error-box" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? "Подождите…" : registering ? "Создать аккаунт" : "Войти"}
            <ArrowRight size={17} />
          </button>
        </form>
        <p className="auth-trust">
          <ShieldCheck size={16} /> Данные каждого аккаунта хранятся отдельно
        </p>
        {config.data?.demo && (
          <div className="demo-access">
            <b>Быстрый вход</b>
            <p>
              Общие ознакомительные аккаунты. Для личных записей создайте свой аккаунт.
            </p>
            <div>
              {[
                ["client@tiao.demo", "Клиент"],
                ["owner@tiao.demo", "Бизнес"],
                ["master@tiao.demo", "Мастер"],
              ].map(([email, label]) => (
                <button disabled={busy} key={email} onClick={() => demo(email)}>
                  {label}
                  <ArrowRight size={13} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
