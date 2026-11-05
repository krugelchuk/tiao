import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Copy, UsersRound } from "lucide-react";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { useApp, useToast } from "../../store";
import { Avatar, ErrorState, Skeleton } from "../../components/ui";
export function TeamPage() {
  const user = useApp((s) => s.user),
    show = useToast((s) => s.show),
    resource = useAsync(api.masters),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const masters =
    resource.data?.filter((m) => m.businessId === user?.businessId) || [];
  return (
    <>
      <div className="section-heading">
        <div>
          <div className="eyebrow">КОМАНДА В ОДНОМ МЕСТЕ</div>
          <h1 className="page-title">Кабинеты мастеров</h1>
          <p className="muted">
            Каждый сотрудник видит только своё расписание.
          </p>
        </div>
        <Link to="/dashboard/services" className="btn btn-secondary">
          Добавить мастера
        </Link>
      </div>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <div className="team-grid">
          <section className="panel">
            <h2>Ваши мастера</h2>
            {masters.map((m) => (
              <div className="team-row" key={m.id}>
                <Avatar name={m.name} />
                <div>
                  <b>{m.name}</b>
                  <p className="muted">{m.specialty}</p>
                </div>
              </div>
            ))}
            {!masters.length && (
              <p className="muted mt-5">
                Сначала добавьте мастера в разделе «Услуги и мастера».
              </p>
            )}
          </section>
          <section className="panel">
            <Mail className="text-brand" />
            <h2 className="mt-4">Пригласить в TIAO</h2>
            <p className="muted mt-2">
              Выдайте доступ сотруднику по его email. Код действует 72 часа и
              используется один раз.
            </p>
            <form
              className="form-stack mt-5"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                setCode("");
                const form = new FormData(e.currentTarget);
                try {
                  const invite = await api.invite(
                    String(form.get("masterId")),
                    String(form.get("email")),
                  );
                  setCode(invite.code);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Мастер
                <select name="masterId" required defaultValue="">
                  <option value="" disabled>
                    Выберите сотрудника
                  </option>
                  {masters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Email сотрудника
                <input type="email" name="email" required />
              </label>
              {error && (
                <p className="error-box" role="alert">
                  {error}
                </p>
              )}
              <button
                className="btn btn-primary"
                disabled={busy || !masters.length}
              >
                <UsersRound size={17} />
                {busy ? "Создаём…" : "Создать приглашение"}
              </button>
            </form>
            {code && (
              <div className="invite-code">
                <b>Передайте код сотруднику</b>
                <p>
                  На странице регистрации он выбирает «Мастер» и указывает ту же
                  почту.
                </p>
                <code>{code}</code>
                <button
                  className="btn btn-secondary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(code);
                      show("Код скопирован");
                    } catch {
                      show("Выделите код и скопируйте вручную");
                    }
                  }}
                >
                  <Copy size={15} />
                  Скопировать
                </button>
                <small>Письмо автоматически не отправляется.</small>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
