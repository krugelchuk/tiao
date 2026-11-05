import { copy } from "../../i18n/ru";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isoDate } from "../../lib/format";
export function Calendar({
  value,
  onChange,
}: {
  value: string;
  onChange: (date: string) => void;
}) {
  const [month, setMonth] = useState(
    () => new Date((value || isoDate()) + "T12:00:00"),
  );
  const year = month.getFullYear(),
    m = month.getMonth();
  const blanks = (new Date(year, m, 1).getDay() + 6) % 7;
  const days = new Date(year, m + 1, 0).getDate();
  return (
    <div className="calendar">
      <div className="calendar-header">
        <button
          className="icon-btn"
          aria-label={copy.calendar_32}
          onClick={() => setMonth(new Date(year, m - 1, 1))}
        >
          <ChevronLeft size={18} />
        </button>
        <b>
          {new Intl.DateTimeFormat("ru-RU", {
            month: "long",
            year: "numeric",
          }).format(month)}
        </b>
        <button
          className="icon-btn"
          aria-label={copy.calendar_33}
          onClick={() => setMonth(new Date(year, m + 1, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="calendar-grid">
        {[
          copy.calendar_34,
          copy.calendar_35,
          copy.calendar_36,
          copy.calendar_37,
          copy.calendar_38,
          copy.calendar_39,
          copy.calendar_40,
        ].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = `${year}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
          return (
            <button
              type="button"
              key={date}
              disabled={date < isoDate()}
              aria-label={date}
              aria-pressed={value === date}
              className={value === date ? "selected" : ""}
              onClick={() => onChange(date)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
