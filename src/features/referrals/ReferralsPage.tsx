import { copy } from "../../i18n/ru";
import { Copy, Gift, Users, CheckCircle2 } from "lucide-react";
import { useAsync } from "../../lib/useAsync";
import { api } from "../../services/api";
import { useApp, useToast } from "../../store";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../components/ui";
export function ReferralsPage({ business = false }: { business?: boolean }) {
  const user = useApp((s) => s.user);
  const show = useToast((s) => s.show);
  const { data, loading, error, reload } = useAsync(api.referrals);
  const referrals = data?.filter(
    (r) => r.role === (business ? "business" : "client"),
  );
  const code = business ? "TIAO-PARTNER" : user?.referralCode || "TIAO-DANA";
  const url = `${window.location.origin}/login?ref=${code}`;
  return (
    <div className={business ? "" : "container page narrow"}>
      <div className="eyebrow">{copy.referralspage_241}</div>
      <h1 className="page-title">
        {business ? copy.referralspage_242 : copy.referralspage_243}
      </h1>
      <div className="notice mb-6">
        <p>
          Реферальная программа готовится к запуску. Ссылка пока не начисляет бонусы и
          не отслеживает приглашённых пользователей.
        </p>
      </div>
      <div className="referral-hero panel">
        <div className="referral-gift">
          <Gift size={50} />
        </div>
        <h2>{business ? copy.referralspage_244 : copy.referralspage_245}</h2>
        <p className="muted">
          {copy.referralspage_246}
          {business ? copy.referralspage_247 : copy.referralspage_248}.
        </p>
        <div className="referral-copy">
          <input aria-label={copy.referralspage_249} value={url} readOnly />
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                show(copy.referralspage_250);
              } catch {
                show(copy.referralspage_251);
              }
            }}
          >
            <Copy size={17} />
            {copy.referralspage_252}
          </Button>
        </div>
        <small className="muted">
          {copy.referralspage_253}
          <b>{code}</b>
        </small>
      </div>
      <div className="stats-row">
        <div className="panel">
          <Users />
          <b>{referrals?.length || 0}</b>
          <span>{copy.referralspage_254}</span>
        </div>
        <div className="panel">
          <CheckCircle2 />
          <b>{referrals?.filter((r) => r.status === "booked").length || 0}</b>
          <span>{copy.referralspage_255}</span>
        </div>
        <div className="panel">
          <Gift />
          <b>{referrals?.reduce((sum, r) => sum + r.bonus, 0) || 0}</b>
          <span>{copy.referralspage_256}</span>
        </div>
      </div>
      <div className="panel">
        <h2>{business ? copy.referralspage_257 : copy.referralspage_258}</h2>
        {loading ? (
          <Skeleton />
        ) : error ? (
          <ErrorState error={error} retry={reload} />
        ) : !referrals?.length ? (
          <EmptyState title={copy.referralspage_259} />
        ) : (
          referrals.map((r) => (
            <div className="transaction" key={r.id}>
              <Avatar name={r.name} />
              <b className="flex-1">{r.name}</b>
              <Badge
                status={r.status === "booked" ? "confirmed" : "pending_payment"}
              >
                {r.status === "booked"
                  ? copy.referralspage_260
                  : copy.referralspage_261}
              </Badge>
              <strong>+{r.bonus}</strong>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
