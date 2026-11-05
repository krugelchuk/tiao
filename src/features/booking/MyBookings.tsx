import { copy } from "../../i18n/ru";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, MapPin } from "lucide-react";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../services/api";
import { useApp, useToast } from "../../store";
import { dateLabel, money } from "../../lib/format";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
  Tabs,
} from "../../components/ui";
import { ru } from "../../i18n/ru";
export function MyBookings() {
  const user = useApp((s) => s.user);
  const toast = useToast((s) => s.show);
  const [tab, setTab] = useState(0);
  const [cancelId, setCancelId] = useState("");
  const [busy, setBusy] = useState(false);
  const resource = useAsync(() =>
    Promise.all([api.bookings(), api.businesses(), api.services()]),
  );
  const isUpcoming = (booking: import("../../types").Booking) =>
    ["confirmed", "pending_payment"].includes(booking.status) &&
    new Date(`${booking.date}T${booking.time}:00+05:00`).getTime() >=
      Date.now();
  const bookings = resource.data?.[0]
    .filter(
      (b) =>
        b.userId === user?.id && (tab === 0 ? isUpcoming(b) : !isUpcoming(b)),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="container page narrow">
      <div className="eyebrow">{copy.mybookings_87}</div>
      <h1 className="page-title">{copy.layout_15}</h1>
      <Tabs
        items={[copy.mybookings_88, copy.mybookings_89]}
        value={tab}
        onChange={setTab}
      />
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : !bookings?.length ? (
        <EmptyState title={copy.mybookings_90} text={copy.mybookings_91}>
          <Link className="btn btn-primary" to="/search">
            {copy.layout_14}
          </Link>
        </EmptyState>
      ) : (
        <div className="booking-list">
          {bookings.map((b) => {
            const business = resource.data?.[1].find(
              (item) => item.id === b.businessId,
            );
            const service = resource.data?.[2].find(
              (item) => item.id === b.serviceId,
            );
            return (
              <article className="panel booking-list-item" key={b.id}>
                <img src={business?.image} alt="" />
                <div className="flex-1">
                  <div className="flex flex-wrap gap-3 items-center">
                    <h3>
                      {b.serviceName || service?.name || copy.mybookings_92}
                    </h3>
                    <Badge status={b.status} />
                  </div>
                  <p className="muted mt-2">{business?.name}</p>
                  <div className="booking-details">
                    <span>
                      <CalendarDays size={15} />
                      {dateLabel(b.date)}, {b.time}
                    </span>
                    <span>
                      <MapPin size={15} />
                      {business?.address}
                    </span>
                  </div>
                  <small>
                    {copy.mybookings_93}
                    {money(b.prepaymentPaid)}
                  </small>
                  <div className="flex gap-3 mt-4">
                    {isUpcoming(b) && (
                      <Button
                        variant="secondary"
                        onClick={() => setCancelId(b.id)}
                      >
                        {copy.mybookings_94}
                      </Button>
                    )}
                    <Link
                      className="btn btn-ghost"
                      to={`/booking/${b.serviceId}`}
                    >
                      {b.status === "pending_payment"
                        ? copy.mybookings_95
                        : copy.mybookings_96}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {cancelId && (
        <Modal
          title={copy.mybookings_97}
          onClose={() => {
            if (!busy) setCancelId("");
          }}
        >
          <p className="muted leading-7">{ru.cancelPolicy}</p>
          <div className="notice mt-4">{copy.mybookings_98}</div>
          <div className="form-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setCancelId("")}
            >
              {copy.mybookings_99}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await api.cancel(cancelId);
                  toast(
                    result.refunded ? copy.mybookings_100 : copy.mybookings_101,
                  );
                  setCancelId("");
                  resource.reload();
                } catch (e) {
                  toast(e instanceof Error ? e.message : copy.mybookings_102);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? copy.mybookings_103 : copy.mybookings_104}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
