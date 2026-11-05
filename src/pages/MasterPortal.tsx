import { useState, useEffect } from "react";
import {
  Check,
  UserX,
  Clock3,
  CalendarDays,
  Scissors,
  RefreshCw,
} from "lucide-react";
import { api } from "../services/api";
import { useAsync } from "../lib/useAsync";
import { useApp, useToast } from "../store";
import { isoDate, dateLabel } from "../lib/format";
import {
  Badge,
  ErrorState,
  Skeleton,
  EmptyState,
  Modal,
} from "../components/ui";
import type { Booking } from "../types";
export function MasterPortal() {
  const user = useApp((s) => s.user),
    show = useToast((s) => s.show),
    [date, setDate] = useState(isoDate()),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState<Booking>(),
    [busy, setBusy] = useState(false);
  const resource = useAsync(() =>
    Promise.all([api.bookings(), api.services(), api.businesses()]),
  );
  useEffect(() => {
    const timer = setInterval(resource.reload, 30000);
    return () => clearInterval(timer);
  }, [resource.reload]);
  const all = resource.data?.[0] || [],
    today = all.filter((b) => b.date === date),
    appointments = today
      .filter((b) => filter === "all" || b.status === filter)
      .sort((a, b) => a.time.localeCompare(b.time));
  const business = resource.data?.[2].find((b) => b.id === user?.businessId);
  const hasStarted = (b: Booking) =>
    new Date(`${b.date}T${b.time}:00+05:00`).getTime() <= Date.now();
  async function mark(status: "completed" | "no_show") {
    if (!selected) return;
    setBusy(true);
    try {
      await api.markBooking(selected.id, status);
      show(
        status === "completed"
          ? "Визит завершён, бонус начислен клиенту"
          : "Неявка отмечена",
      );
      setSelected(undefined);
      resource.reload();
    } catch (e) {
      show((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container page master-portal">
      <div className="master-welcome">
        <div>
          <div className="eyebrow">
            КАБИНЕТ МАСТЕРА • {business?.name || "TIAO"}
          </div>
          <h1>
            Хорошего дня,
            <br />
            <span>{user?.name}.</span>
          </h1>
          <p>Ваши клиенты, ваше время. Всё по порядку.</p>
        </div>
        <div className="master-emblem">
          <Scissors size={80} strokeWidth={1} />
          <small>MAKE TIME MATTER</small>
        </div>
      </div>
      <div className="master-stats">
        {[
          [
            CalendarDays,
            "Записей на день",
            today.filter((b) => b.status !== "cancelled").length,
          ],
          [
            Clock3,
            "Ожидают визита",
            today.filter((b) => b.status === "confirmed").length,
          ],
          [
            Check,
            "Завершено",
            today.filter((b) => b.status === "completed").length,
          ],
        ].map(([Icon, label, value]) => {
          const I = Icon as typeof Check;
          return (
            <div className="panel" key={String(label)}>
              <I size={22} />
              <div>
                <small>{String(label)}</small>
                <strong>{String(value)}</strong>
              </div>
            </div>
          );
        })}
      </div>
      <div className="master-toolbar">
        <div>
          <h2>Расписание</h2>
          <p className="muted">{dateLabel(date)} · Астана, UTC+5</p>
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            aria-label="Дата расписания"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <button
            className="btn btn-secondary"
            onClick={() => setDate(isoDate())}
          >
            Сегодня
          </button>
          <button
            className="btn btn-secondary"
            onClick={resource.reload}
            aria-label="Обновить расписание"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      <div className="schedule-tabs">
        {[
          ["all", "Все"],
          ["confirmed", "Ожидают"],
          ["completed", "Завершены"],
          ["no_show", "Неявки"],
          ["cancelled", "Отменены"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={filter === value ? "active" : ""}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : !resource.data ? (
        <Skeleton />
      ) : !appointments.length ? (
        <div className="panel">
          <EmptyState
            title="На этот день записей нет"
            text="Новые записи появятся здесь автоматически."
          />
        </div>
      ) : (
        <div className="master-timeline">
          {appointments.map((b) => (
            <article className={`master-appointment ${b.status}`} key={b.id}>
              <div className="master-time">
                <strong>{b.time}</strong>
                <small>{b.durationMin || 30} минут</small>
              </div>
              <div className="master-appointment-content">
                <div>
                  <h3>{b.clientName}</h3>
                  <p>
                    {b.serviceName ||
                      resource.data?.[1].find((s) => s.id === b.serviceId)
                        ?.name}
                  </p>
                  {b.comment && (
                    <small className="appointment-comment">{b.comment}</small>
                  )}
                </div>
                <div className="master-appointment-actions">
                  <Badge status={b.status} />
                  <button
                    className="btn btn-secondary"
                    onClick={() => setSelected(b)}
                  >
                    Открыть запись
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="helper mt-6">
        Расписание обновляется каждые 30 секунд. Здесь только записи,
        назначенные вам. Владелец видит общую статистику бизнеса.
      </p>
      {selected && (
        <Modal
          title="Запись клиента"
          onClose={() => !busy && setSelected(undefined)}
        >
          <h2>{selected.clientName}</h2>
          <p className="muted mt-3">
            {dateLabel(selected.date)}, {selected.time} · {selected.serviceName}
          </p>
          <div className="notice mt-5">
            <p>{selected.comment || "Клиент не оставил комментарий."}</p>
          </div>
          <div className="mt-5">
            <Badge status={selected.status} />
          </div>
          {selected.status === "confirmed" &&
            (hasStarted(selected) ? (
              <div className="form-actions">
                <button
                  disabled={busy}
                  className="btn btn-secondary"
                  onClick={() => mark("no_show")}
                >
                  <UserX size={17} />
                  Не пришёл
                </button>
                <button
                  disabled={busy}
                  className="btn btn-primary"
                  onClick={() => mark("completed")}
                >
                  <Check size={17} />
                  Завершить
                </button>
              </div>
            ) : (
              <p className="helper">
                Отметить результат можно после наступления времени записи.
              </p>
            ))}
        </Modal>
      )}
    </div>
  );
}
