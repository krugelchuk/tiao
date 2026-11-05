import { copy } from "../i18n/ru";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Scissors, Store, UserRound } from "lucide-react";
import { Button, Stepper } from "../components/ui";
import { ru } from "../i18n/ru";
import { api } from "../services/api";
import { useApp, useToast } from "../store";
const schema = z
  .object({
    type: z.string().min(1, copy.onboarding_380),
    name: z.string().trim().min(2, copy.settingspage_228),
    address: z.string().trim().min(5, copy.settingspage_229),
    service: z.string().trim().min(2, copy.onboarding_381),
    price: z.coerce.number().min(100, copy.onboarding_382),
    duration: z.coerce.number().min(5).max(480),
    prepaymentType: z.enum(["fixed", "percent"]),
    prepayment: z.coerce.number().min(1, copy.servicespage_189),
    policy: z.string().trim().min(10, copy.settingspage_230),
  })
  .superRefine((v, ctx) => {
    if (v.prepayment > (v.prepaymentType === "percent" ? 100 : v.price))
      ctx.addIssue({
        code: "custom",
        path: ["prepayment"],
        message:
          v.prepaymentType === "percent"
            ? copy.onboarding_383
            : copy.onboarding_384,
      });
  });
type Values = z.infer<typeof schema>;
export function Onboarding() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const show = useToast((s) => s.show);
  const {
    register,
    watch,
    setValue,
    trigger,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: "",
      name: "",
      address: "",
      service: copy.home_364,
      price: 6000,
      duration: 60,
      prepaymentType: "percent",
      prepayment: 30,
      policy: ru.cancelPolicy,
    },
  });
  const fields: (keyof Values)[][] = [
    ["type"],
    ["name", "address"],
    ["service", "price", "duration"],
    ["prepaymentType", "prepayment", "policy"],
  ];
  return (
    <div className="container page onboarding">
      <div className="eyebrow">{copy.onboarding_385}</div>
      <h1 className="page-title">{copy.onboarding_386}</h1>
      <p className="muted">{copy.onboarding_387}</p>
      <Stepper steps={ru.onboardingSteps} step={step} />
      <form
        className="panel form-stack"
        onSubmit={handleSubmit(async (values) => {
          try {
            await api.saveSettings(values);
            await api.saveService({
              id: crypto.randomUUID(),
              businessId: useApp.getState().user?.businessId || "",
              name: values.service,
              price: values.price,
              durationMin: values.duration,
              prepaymentAmount:
                values.prepaymentType === "percent"
                  ? Math.round((values.price * values.prepayment) / 100)
                  : values.prepayment,
            });
            show(copy.onboarding_388);
            navigate("/dashboard");
          } catch {
            show(copy.onboarding_389);
          }
        })}
      >
        <h2>
          {
            [
              copy.onboarding_390,
              copy.onboarding_391,
              copy.onboarding_392,
              copy.onboarding_393,
            ][step]
          }
        </h2>
        {step === 0 && (
          <div className="type-options">
            {[
              [copy.onboarding_394, Store],
              [copy.onboarding_395, Scissors],
              [copy.onboarding_396, UserRound],
            ].map(([name, Icon]) => {
              const I = Icon as typeof Store;
              return (
                <button
                  type="button"
                  key={String(name)}
                  className={`type-option ${watch("type") === name ? "selected" : ""}`}
                  onClick={() =>
                    setValue("type", String(name), { shouldValidate: true })
                  }
                >
                  <I size={30} />
                  <b>{String(name)}</b>
                </button>
              );
            })}
            {errors.type && (
              <p className="field-error">{errors.type.message}</p>
            )}
          </div>
        )}
        {step === 1 && (
          <>
            <label>
              {copy.settingspage_236}
              <input {...register("name")} placeholder={copy.onboarding_397} />
              {errors.name && (
                <span className="field-error">{errors.name.message}</span>
              )}
            </label>
            <label>
              {copy.onboarding_398}
              <input
                {...register("address")}
                placeholder={copy.onboarding_399}
              />
              {errors.address && (
                <span className="field-error">{errors.address.message}</span>
              )}
            </label>
          </>
        )}
        {step === 2 &&
          (["service", "price", "duration"] as const).map((key, i) => (
            <label key={key}>
              {
                [
                  copy.onboarding_400,
                  copy.servicespage_221,
                  copy.servicespage_222,
                ][i]
              }
              <input type={i ? "number" : "text"} {...register(key)} />
              {errors[key] && (
                <span className="field-error">{errors[key]?.message}</span>
              )}
            </label>
          ))}
        {step === 3 && (
          <>
            <label>
              {copy.onboarding_401}
              <select {...register("prepaymentType")}>
                <option value="percent">{copy.onboarding_402}</option>
                <option value="fixed">{copy.onboarding_403}</option>
              </select>
            </label>
            <label>
              {copy.onboarding_404}
              {watch("prepaymentType") === "percent" ? "%" : "₸"}
              <input type="number" {...register("prepayment")} />
              {errors.prepayment && (
                <span className="field-error">{errors.prepayment.message}</span>
              )}
            </label>
            <label>
              {copy.settingspage_239}
              <textarea rows={4} {...register("policy")} readOnly />
              {errors.policy && (
                <span className="field-error">{errors.policy.message}</span>
              )}
            </label>
            <p className="helper">{copy.onboarding_405}</p>
          </>
        )}
        <div className="form-actions">
          {step > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setStep(step - 1)}
            >
              {copy.bookingpage_75}
            </Button>
          )}
          {step < 3 ? (
            <Button
              type="button"
              onClick={async () => {
                if (await trigger(fields[step])) setStep(step + 1);
              }}
            >
              {copy.bookingpage_78}
              <ArrowRight size={16} />
            </Button>
          ) : (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? copy.onboarding_406 : copy.onboarding_407}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
