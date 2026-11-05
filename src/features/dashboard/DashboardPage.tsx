import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import {
  Wallet,
  Users,
  UserX,
  CalendarCheck,
  ArrowUpRight,
  Download,
  RefreshCw,
} from "lucide-react";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { money, dateLabel } from "../../lib/format";
import { useApp } from "../../store";
import { ErrorState, Skeleton } from "../../components/ui";
export function DashboardPage() {
  const user = useApp((s) => s.user),
    [days, setDays] = useState(7),
    resource = useAsync(() => api.analytics(days), [days]);
  useEffect(() => {
    const id = setInterval(resource.reload, 30000);
    return () => clearInterval(id);
  }, [resource.reload]);
  const data = resource.data;
  function download() {
    if (!data) return;
    const csv =
      "\uFEFFДата;Выручка, ₸;Завершено;Неявки;Отмены\n" +
      data.chart
        .map((r) =>
          [r.date, r.revenue, r.completed, r.noShow, r.cancelled].join(";"),
        )
        .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `TIAO-analytics-${days}days.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <div className="section-heading">
        <div>
          <div className="eyebrow">ПУЛЬС ВАШЕГО БИЗНЕСА</div>
          <h1 className="page-title">
            Всё важное — перед вами<span className="greeting-spark">✳</span>
          </h1>
          <p className="muted">
            {user?.name}, вот как идут дела за выбранный период.
          </p>
        </div>
        <Link to="/dashboard/calendar" className="btn btn-primary">
          Расписание
          <ArrowUpRight size={17} />
        </Link>
      </div>
      <div className="analytics-toolbar">
        <div className="mode-switch">
          {[7, 30].map((n) => (
            <button
              key={n}
              className={days === n ? "active" : ""}
              onClick={() => setDays(n)}
            >
              {n} дней
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            className="btn btn-secondary"
            onClick={resource.reload}
            aria-label="Обновить аналитику"
          >
            <RefreshCw size={16} />
          </button>
          <button
            className="btn btn-secondary"
            onClick={download}
            disabled={!data}
          >
            <Download size={16} />
            CSV
          </button>
        </div>
      </div>
      {resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : !data ? (
        <Skeleton />
      ) : (
        <>
          <div className="kpi-grid analytics-kpis">
            {[
              {
                label: "Выручка за услуги",
                value: money(data.revenue),
                detail: "Только завершённые визиты",
                Icon: Wallet,
              },
              {
                label: "Завершено визитов",
                value: data.completed,
                detail: `Всего записей: ${data.total}`,
                Icon: CalendarCheck,
              },
              {
                label: "Клиенты не пришли",
                value: data.noShow,
                detail: `${data.noShowRate}% завершённых исходов`,
                Icon: UserX,
              },
              {
                label: "Отменено заранее",
                value: data.cancelled,
                detail: "Не включены в неявки",
                Icon: Users,
              },
            ].map(({ label, value, detail, Icon }) => (
              <div className="panel kpi" key={label}>
                <span className="kpi-icon">
                  <Icon size={20} />
                </span>
                <span>{label}</span>
                <strong>{value}</strong>
                <small>{detail}</small>
              </div>
            ))}
          </div>
          <div className="chart-grid">
            <section className="panel chart-panel">
              <div className="section-heading">
                <h2>Выручка</h2>
                <span className="chart-key">
                  <i />₸
                </span>
              </div>
              <strong className="chart-total">{money(data.revenue)}</strong>
              <p className="muted text-sm">
                Стоимость оказанных услуг, включая предоплату
              </p>
              <div className="chart" aria-label="Выручка по дням">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.chart}>
                    <defs>
                      <linearGradient id="earnings" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="#c8102e"
                          stopOpacity={0.24}
                        />
                        <stop
                          offset="100%"
                          stopColor="#c8102e"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#edf0f2" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(d) =>
                        d.slice(5).split("-").reverse().join(".")
                      }
                      tick={{ fontSize: 11 }}
                      minTickGap={25}
                    />
                    <YAxis tick={{ fontSize: 11 }} width={55} />
                    <Tooltip
                      labelFormatter={(d) => dateLabel(String(d))}
                      formatter={(v: number) => money(v)}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Выручка"
                      stroke="#c8102e"
                      strokeWidth={3}
                      fill="url(#earnings)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="panel chart-panel">
              <h2>Посещения и неявки</h2>
              <p className="muted mt-2">Что произошло с записями</p>
              <div
                className="chart mt-9"
                aria-label="Посещения и неявки по дням"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.chart}>
                    <CartesianGrid vertical={false} stroke="#edf0f2" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(d) =>
                        d.slice(5).split("-").reverse().join(".")
                      }
                      tick={{ fontSize: 11 }}
                      minTickGap={25}
                    />
                    <YAxis allowDecimals={false} width={25} />
                    <Tooltip labelFormatter={(d) => dateLabel(String(d))} />
                    <Legend />
                    <Bar
                      dataKey="completed"
                      name="Пришли"
                      fill="#75b5a1"
                      stackId="visits"
                    />
                    <Bar
                      dataKey="noShow"
                      name="Не пришли"
                      fill="#c8102e"
                      stackId="visits"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
          <div className="insight-strip">
            <UserX size={24} />
            <div>
              <b>{money(data.lostRevenue)} — недополученная стоимость услуг</b>
              <p>
                Сумма по неявкам за вычетом предоплаты. Это оценка по записям, а
                не бухгалтерская прибыль.
              </p>
            </div>
            <Link to="/dashboard/calendar">Посмотреть записи →</Link>
          </div>
          <p className="helper">
            Период включает сегодня. Доля неявок = неявки / (завершённые визиты
            + неявки). Время: Астана, UTC+5. Суммы рассчитаны по записям;
            платёжный сервис пока не подключён.
          </p>
        </>
      )}
    </>
  );
}
