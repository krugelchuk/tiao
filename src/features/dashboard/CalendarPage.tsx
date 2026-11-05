import { useApp } from "../../store";
import { copy } from "../../i18n/ru";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Check, UserX } from "lucide-react";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../services/api";
import { isoDate, dateLabel, money } from "../../lib/format";
import { useToast } from "../../store";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
  Tabs,
} from "../../components/ui";
import type { Booking } from "../../types";
export function CalendarPage() {
  const [date, setDate] = useState(isoDate());
  const [view, setView] = useState(0);
  const [selected, setSelected] = useState<Booking>();
  const [busy, setBusy] = useState(false);
  const show = useToast((s) => s.show);
  const resource = useAsync(() =>
    Promise.all([api.bookings(), api.services(), api.masters()]),
  );
  const shift = (days: number) => {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate() + days);
    setDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
  };
  const dates = Array.from({ length: view ? 7 : 1 }, (_, i) => {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate() + i);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const mark = async (status: "completed" | "no_show") => {
    if (!selected) return;
    setBusy(true);
    try {
      await api.markBooking(selected.id, status);
      show(
        status === "completed" ? copy.calendarpage_133 : copy.calendarpage_134,
      );
      setSelected(undefined);
      resource.reload();
    } catch (e) {
      show((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="eyebrow">{copy.calendarpage_136}</div>
      <h1 className="page-title">{copy.calendarpage_137}</h1>
      <div className="calendar-toolbar">
        <div className="flex items-center gap-2">
          <button
            className="icon-btn bordered"
            aria-label={copy.calendarpage_138}
            onClick={() => shift(view ? -7 : -1)}
          >
            <ChevronLeft size={18} />
          </button>
          <input
            type="date"
            aria-label={copy.calendarpage_139}
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          <button
            className="icon-btn bordered"
            aria-label={copy.calendarpage_140}
            onClick={() => shift(view ? 7 : 1)}
          >
            <ChevronRight size={18} />
          </button>
          <Button variant="secondary" onClick={() => setDate(isoDate())}>
            {copy.calendarpage_141}
          </Button>
        </div>
        <Tabs
          items={[copy.calendarpage_142, copy.calendarpage_143]}
          value={view}
          onChange={setView}
        />
      </div>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <div className={`schedule-grid ${view ? "week" : ""}`}>
          {dates.map((day) => (
            <div className="schedule-day" key={day}>
              <div className="schedule-day-title">
                <b>{dateLabel(day)}</b>
                <small>
                  {new Intl.DateTimeFormat("ru", { weekday: "long" }).format(
                    new Date(day + "T12:00:00"),
                  )}
                </small>
              </div>
              {resource.data?.[0]
                .filter(
                  (b) =>
                    b.businessId === useApp.getState().user?.businessId &&
                    b.date === day,
                )
                .sort((a, b) => a.time.localeCompare(b.time))
                .map((b) => (
                  <button
                    className={`schedule-event status-${b.status}`}
                    key={b.id}
                    onClick={() => setSelected(b)}
                  >
                    <span className="flex justify-between gap-2">
                      <b>{b.time}</b>
                      <small>{money(b.prepaymentPaid)}</small>
                    </span>
                    <h3>{b.clientName}</h3>
                    <p>
                      {
                        resource.data?.[1].find((s) => s.id === b.serviceId)
                          ?.name
                      }
                    </p>
                    <Badge status={b.status} />
                  </button>
                ))}
              {!resource.data?.[0].some(
                (b) =>
                  b.businessId === useApp.getState().user?.businessId &&
                  b.date === day,
              ) && (
                <EmptyState
                  title={copy.calendarpage_144}
                  text={copy.calendarpage_145}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          title={copy.calendarpage_146}
          onClose={() => {
            if (!busy) setSelected(undefined);
          }}
        >
          <h3>{selected.clientName}</h3>
          <p className="muted my-4">
            {dateLabel(selected.date)}, {selected.time} ·{" "}
            {resource.data?.[2].find((m) => m.id === selected.masterId)?.name}
          </p>
          <Badge status={selected.status} />
          <div className="summary-line mt-4">
            <span>{copy.bookingpage_82}</span>
            <b>{money(selected.prepaymentPaid)}</b>
          </div>
          <p>{selected.comment || copy.calendarpage_147}</p>
          {selected.status === "confirmed" &&
            new Date(`${selected.date}T${selected.time}:00+05:00`).getTime() <=
              Date.now() && (
              <div className="form-actions">
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() => mark("no_show")}
                >
                  <UserX size={16} />
                  {copy.calendarpage_148}
                </Button>
                <Button disabled={busy} onClick={() => mark("completed")}>
                  <Check size={16} />
                  {copy.calendarpage_149}
                </Button>
              </div>
            )}
        </Modal>
      )}
    </>
  );
}
