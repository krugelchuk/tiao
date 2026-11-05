import { copy } from "../../i18n/ru";
import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { money } from "../../lib/format";
import { useToast } from "../../store";
import { Button, ErrorState, Modal, Skeleton } from "../../components/ui";
import type { Plan } from "../../types";
export function BillingPage() {
  const [selected, setSelected] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const show = useToast((s) => s.show);
  const resource = useAsync(() =>
    Promise.all([api.plans(), api.currentPlan()]),
  );
  return (
    <>
      <div className="eyebrow">{copy.billingpage_105}</div>
      <h1 className="page-title">{copy.billingpage_106}</h1>
      <p className="muted mb-8">{copy.billingpage_107}</p>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <div className="plans-grid">
          {resource.data?.[0].map((plan) => (
            <article
              className={`panel plan ${plan.id === "pro" ? "featured" : ""}`}
              key={plan.id}
            >
              {plan.id === "pro" && (
                <span className="plan-badge">
                  <Sparkles size={13} />
                  {copy.billingpage_108}
                </span>
              )}
              <h2>{plan.name}</h2>
              <div className="plan-price">
                {money(plan.price)}
                <small>{copy.billingpage_109}</small>
              </div>
              <p className="muted">
                {copy.billingpage_110}
                {plan.commission}
                {copy.billingpage_111}
              </p>
              <hr />
              <ul>
                {plan.features.map((f) => (
                  <li key={f}>
                    <Check size={17} />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                variant={plan.id === "pro" ? "primary" : "secondary"}
                className="w-full"
                disabled={resource.data?.[1] === plan.id}
                onClick={() => setSelected(plan)}
              >
                {resource.data?.[1] === plan.id
                  ? copy.billingpage_112
                  : copy.billingpage_113}
              </Button>
            </article>
          ))}
        </div>
      )}
      <div className="panel mt-8">
        <h2>{copy.billingpage_114}</h2>
        <div className="service-row">
          <div>
            <h3>{copy.billingpage_115}</h3>
            <p className="muted">{copy.billingpage_116}</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => show(copy.billingpage_117)}
          >
            {copy.billingpage_118}
          </Button>
        </div>
        <div className="service-row">
          <div>
            <h3>{copy.billingpage_119}</h3>
            <p className="muted">{copy.billingpage_120}</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => show(copy.billingpage_121)}
          >
            {copy.billingpage_122}
          </Button>
        </div>
        <p className="helper">{copy.billingpage_123}</p>
      </div>
      {selected && (
        <Modal
          title={copy.billingpage_124(selected.name)}
          onClose={() => {
            if (!busy) setSelected(undefined);
          }}
        >
          <p>
            {copy.billingpage_125}
            <b>
              {money(selected.price)}
              {copy.billingpage_126}
            </b>
            {copy.billingpage_127}
            {selected.commission}%.
          </p>
          <p className="muted mt-4">{copy.billingpage_128}</p>
          <div className="form-actions">
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => setSelected(undefined)}
            >
              {copy.billingpage_129}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api.choosePlan(selected.id);
                  show(copy.billingpage_130);
                  setSelected(undefined);
                  resource.reload();
                } catch {
                  show(copy.billingpage_131);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {copy.billingpage_132}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
