import { copy } from "../../i18n/ru";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ShieldCheck,
  CreditCard,
  Coins,
  Clock3,
} from "lucide-react";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../services/api";
import { useApp } from "../../store";
import { money, dateLabel, isoDate } from "../../lib/format";
import type { BookingDraft, Booking } from "../../types";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  Stepper,
} from "../../components/ui";
import { Calendar } from "../../components/ui/Calendar";
import { ru } from "../../i18n/ru";
export function BookingPage() {
  const { serviceId } = useParams();
  const saved = useApp((s) => s.draft);
  const setDraft = useApp((s) => s.setDraft);
  const balance = useApp((s) => s.balance);
  const [draft, updateDraft] = useState<BookingDraft>(
    saved && saved.serviceId === serviceId
      ? saved
      : {
          serviceId: serviceId || "",
          masterId: "",
          date: isoDate(1),
          time: "",
          comment: "",
          useTokens: false,
        },
  );
  const update = (patch: Partial<BookingDraft>) => {
    const next = { ...draft, ...patch };
    updateDraft(next);
    setDraft(next);
  };
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Booking>();
  const resource = useAsync(() =>
    Promise.all([api.services(), api.businesses(), api.masters()]),
  );
  const slots = useAsync(
    () =>
      draft.masterId
        ? api.slots(draft.masterId, draft.date, draft.serviceId)
        : Promise.resolve([]),
    [draft.masterId, draft.date, draft.serviceId],
  );
  const service = resource.data?.[0].find((s) => s.id === serviceId);
  const business = resource.data?.[1].find((b) => b.id === service?.businessId);
  const masters = resource.data?.[2].filter(
    (m) => m.businessId === service?.businessId,
  );
  const tokens =
    service && draft.useTokens
      ? Math.min(balance, Math.floor(service.prepaymentAmount / 20))
      : 0;
  const pay = async () => {
    setBusy(true);
    setError("");
    try {
      setConfirmed(await api.pay(draft, fail));
    } catch (e) {
      setError(e instanceof Error ? e.message : copy.bookingpage_44);
    } finally {
      setBusy(false);
    }
  };
  if (resource.loading)
    return (
      <div className="container page">
        <Skeleton />
      </div>
    );
  if (resource.error)
    return <ErrorState error={resource.error} retry={resource.reload} />;
  if (!service || !business)
    return (
      <EmptyState title={copy.bookingpage_45}>
        <Link to="/search">{copy.bookingpage_46}</Link>
      </EmptyState>
    );
  if (confirmed)
    return (
      <div className="container page">
        <div className="confirmation panel">
          <span className="confirmation-icon">
            <CheckCircle2 size={46} />
          </span>
          <div className="eyebrow">{copy.bookingpage_47}</div>
          <h1>{copy.bookingpage_48}</h1>
          <p>
            {business.name}
            {copy.bookingpage_49}
            <br />
            <b>
              {dateLabel(confirmed.date)}
              {copy.bookingpage_50}
              {confirmed.time}
            </b>
          </p>
          <div className="summary-line">
            <span>{service.name}</span>
            <b>{money(service.price)}</b>
          </div>
          <div className="summary-line">
            <span>{copy.bookingpage_51}</span>
            <b>{money(confirmed.prepaymentPaid)}</b>
          </div>
          <div className="summary-line">
            <span>{copy.bookingpage_52}</span>
            <b>{money(service.price - service.prepaymentAmount)}</b>
          </div>
          <p className="helper">{copy.bookingpage_53}</p>
          <Link className="btn btn-primary w-full" to="/me/bookings">
            {copy.bookingpage_54}
            <ArrowRight size={17} />
          </Link>
        </div>
      </div>
    );
  return (
    <div className="container page booking-page">
      <Link to={`/business/${business.id}`} className="back-link">
        <ArrowLeft size={16} />
        {copy.bookingpage_55}
      </Link>
      <h1 className="page-title">{copy.bookingpage_56}</h1>
      <Stepper steps={ru.bookingSteps} step={step} />
      <div className="booking-layout">
        <section className="panel booking-form">
          <h2>
            {
              [
                copy.bookingpage_57,
                copy.bookingpage_58,
                copy.bookingpage_59,
                copy.bookingpage_60,
              ][step]
            }
          </h2>
          <p className="muted mb-6">
            {
              [
                copy.bookingpage_61,
                copy.bookingpage_62,
                copy.bookingpage_63,
                copy.bookingpage_64,
              ][step]
            }
          </p>
          {step === 0 && (
            <div className="master-options">
              {masters?.map((m) => (
                <button
                  key={m.id}
                  className={`master-option ${draft.masterId === m.id ? "selected" : ""}`}
                  onClick={() => update({ masterId: m.id, time: "" })}
                  aria-pressed={draft.masterId === m.id}
                >
                  <Avatar name={m.name} />
                  <div>
                    <b>{m.name}</b>
                    <small>{m.specialty}</small>
                  </div>
                  {draft.masterId === m.id && <Check size={20} />}
                </button>
              ))}
            </div>
          )}
          {step === 1 && (
            <div className="date-slot-layout">
              <Calendar
                value={draft.date}
                onChange={(date) => update({ date, time: "" })}
              />
              <div>
                <h3 className="mb-4">{copy.bookingpage_65}</h3>
                {slots.loading ? (
                  <div className="skeleton h-32" />
                ) : slots.error ? (
                  <ErrorState error={slots.error} retry={slots.reload} />
                ) : (
                  <div className="slot-grid">
                    {slots.data?.map((s) => (
                      <button
                        key={s.id}
                        className={`slot ${s.time === draft.time ? "selected" : ""}`}
                        disabled={!s.available}
                        aria-pressed={s.time === draft.time}
                        onClick={() => update({ time: s.time })}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {step === 2 && (
            <label>
              {copy.bookingpage_66}
              <span className="muted">{copy.bookingpage_67}</span>
              <textarea
                rows={5}
                maxLength={500}
                value={draft.comment}
                placeholder={copy.bookingpage_68}
                onChange={(e) => update({ comment: e.target.value })}
              />
              <small className="muted">{draft.comment.length}/500</small>
            </label>
          )}
          {step === 3 && (
            <>
              <div className="payment-card">
                <CreditCard size={25} />
                <div>
                  <b>{copy.bookingpage_69}</b>
                  <p>{copy.bookingpage_70}</p>
                </div>
                <span className="badge blue">БЕЗ СПИСАНИЯ</span>
              </div>
              <label className="check-label token-check">
                <input
                  type="checkbox"
                  checked={draft.useTokens}
                  onChange={(e) => update({ useTokens: e.target.checked })}
                />
                <Coins size={21} />
                <span>
                  {copy.bookingpage_71}
                  <small>
                    {copy.bookingpage_72}
                    {balance}
                    {copy.bookingpage_73}
                  </small>
                </span>
              </label>
              <div className="notice">
                <ShieldCheck size={21} />
                <p>{ru.cancelPolicy}</p>
              </div>
              <label className="check-label text-sm mt-5">
                <input
                  type="checkbox"
                  checked={fail}
                  onChange={(e) => setFail(e.target.checked)}
                />
                {copy.bookingpage_74}
              </label>
            </>
          )}
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <div className="form-actions">
            {step > 0 && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setStep(step - 1);
                  setError("");
                }}
              >
                {copy.bookingpage_75}
              </Button>
            )}
            <Button
              disabled={
                busy ||
                (step === 0 && !draft.masterId) ||
                (step === 1 && (!draft.time || slots.loading))
              }
              onClick={() => (step === 3 ? pay() : setStep(step + 1))}
            >
              {busy
                ? copy.bookingpage_76
                : step === 3
                  ? copy.bookingpage_77(
                      money(service.prepaymentAmount - tokens * 10),
                    )
                  : copy.bookingpage_78}
              {!busy && <ArrowRight size={16} />}
            </Button>
          </div>
        </section>
        <aside className="panel booking-summary">
          <img src={business.image} alt="" />
          <span className="eyebrow">{copy.bookingpage_79}</span>
          <h3>{business.name}</h3>
          <p>{service.name}</p>
          <span className="address">
            <Clock3 size={14} />
            {service.durationMin}
            {copy.bookingpage_80}
          </span>
          {draft.masterId && (
            <p className="muted mt-4">
              {masters?.find((m) => m.id === draft.masterId)?.name} ·{" "}
              {dateLabel(draft.date)} {draft.time}
            </p>
          )}
          <hr />
          <div className="summary-line">
            <span>{copy.bookingpage_81}</span>
            <b>{money(service.price)}</b>
          </div>
          <div className="summary-line">
            <span>{copy.bookingpage_82}</span>
            <b>{money(service.prepaymentAmount)}</b>
          </div>
          {tokens > 0 && (
            <div className="summary-line">
              <span>{copy.bookingpage_83}</span>
              <b>−{money(tokens * 10)}</b>
            </div>
          )}
          <div className="summary-line total">
            <span>{copy.bookingpage_84}</span>
            <b>{money(service.prepaymentAmount - tokens * 10)}</b>
          </div>
          <p className="helper">
            {copy.bookingpage_85}
            {money(service.price - service.prepaymentAmount)}
            {copy.bookingpage_86}
          </p>
        </aside>
      </div>
    </div>
  );
}
