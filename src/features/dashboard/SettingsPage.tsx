import { copy } from "../../i18n/ru";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../store";
import { Button, ErrorState, Skeleton } from "../../components/ui";
import { ru } from "../../i18n/ru";
const schema = z.object({
  name: z.string().trim().min(2, copy.settingspage_228),
  address: z.string().trim().min(5, copy.settingspage_229),
  policy: z.string().min(10, copy.settingspage_230),
  description: z.string().max(600),
  category: z.string(),
  district: z.string(),
  lat: z
    .string()
    .refine(
      (v) =>
        v === "" ||
        (Number.isFinite(Number(v)) && Number(v) >= -90 && Number(v) <= 90),
      "Широта: от −90 до 90",
    ),
  lng: z
    .string()
    .refine(
      (v) =>
        v === "" ||
        (Number.isFinite(Number(v)) && Number(v) >= -180 && Number(v) <= 180),
      "Долгота: от −180 до 180",
    ),
});
export function SettingsPage() {
  const resource = useAsync(api.settings);
  return (
    <>
      <div className="eyebrow">{copy.settingspage_231}</div>
      <h1 className="page-title">{copy.settingspage_232}</h1>
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <SettingsForm data={resource.data || {}} />
      )}
    </>
  );
}
function SettingsForm({ data }: { data: Record<string, unknown> }) {
  const show = useToast((s) => s.show);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: String(data.name || "OLD BOY Barbershop"),
      address: String(data.address || copy.settingspage_233),
      description: String(data.description || ""),
      policy: String(data.policy || ru.cancelPolicy),
      category: String(data.category || "Салоны красоты"),
      district: String(data.district || "Не указан"),
      lat: String(data.lat ?? ""),
      lng: String(data.lng ?? ""),
    },
  });
  return (
    <form
      className="panel form-stack settings-form"
      onSubmit={handleSubmit(async (values) => {
        try {
          await api.saveSettings({ ...data, ...values });
          show(copy.settingspage_234);
        } catch (e) {
          show((e as Error).message);
        }
      })}
    >
      {(["name", "address", "description", "policy"] as const).map((key, i) => (
        <label key={key}>
          {
            [
              copy.settingspage_236,
              copy.settingspage_237,
              copy.settingspage_238,
              copy.settingspage_239,
            ][i]
          }
          {i > 1 ? (
            <textarea rows={4} {...register(key)} readOnly={key === "policy"} />
          ) : (
            <input {...register(key)} />
          )}{" "}
          {errors[key] && (
            <span className="field-error">{errors[key]?.message}</span>
          )}
        </label>
      ))}
      <p className="helper">
        Действует единое правило: бесплатная отмена за 24 часа.
        Изменение срока пока не подключено.
      </p>
      <label>
        Категория
        <select {...register("category")}>
          {ru.categories.slice(1).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Район
        <select {...register("district")}>
          <option>Не указан</option>
          {ru.districts.slice(1).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <h2>Точка на карте</h2>
      <p className="muted">
        Укажите координаты вашего филиала. Если их нет, салон будет доступен в
        списке.
      </p>
      <label>
        Широта
        <input {...register("lat")} placeholder="51.1282" inputMode="decimal" />
        {errors.lat && (
          <span className="field-error">{errors.lat.message}</span>
        )}
      </label>
      <label>
        Долгота
        <input {...register("lng")} placeholder="71.4304" inputMode="decimal" />
        {errors.lng && (
          <span className="field-error">{errors.lng.message}</span>
        )}
      </label>
      <Button disabled={isSubmitting} type="submit">
        {copy.settingspage_240}
      </Button>
    </form>
  );
}
