import { useApp } from "../../store";
import { copy } from "../../i18n/ru";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { api } from "../../services/api";
import { useAsync } from "../../lib/useAsync";
import { money } from "../../lib/format";
import { useToast } from "../../store";
import {
  Avatar,
  Input,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
  Tabs,
} from "../../components/ui";
import type { Service, Master } from "../../types";
const serviceSchema = z
  .object({
    name: z.string().trim().min(2, copy.servicespage_187),
    price: z.coerce.number().min(100, copy.servicespage_188),
    durationMin: z.coerce.number().min(5).max(480),
    prepaymentAmount: z.coerce.number().min(1, copy.servicespage_189),
  })
  .refine((v) => v.prepaymentAmount <= v.price, {
    path: ["prepaymentAmount"],
    message: copy.servicespage_190,
  });
type ServiceValues = z.infer<typeof serviceSchema>;
const masterSchema = z.object({
  name: z.string().trim().min(2, copy.servicespage_191),
  specialty: z.string().trim().min(2, copy.servicespage_192),
});
export function ServicesPage() {
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState<Service | Master | "new">();
  const [deleting, setDeleting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const show = useToast((s) => s.show);
  const resource = useAsync(() => Promise.all([api.services(), api.masters()]));
  const services =
    resource.data?.[0].filter(
      (s) => s.businessId === useApp.getState().user?.businessId,
    ) || [];
  const masters =
    resource.data?.[1].filter(
      (m) => m.businessId === useApp.getState().user?.businessId,
    ) || [];
  const close = () => {
    setEditing(undefined);
    resource.reload();
  };
  return (
    <>
      <div className="section-heading">
        <div>
          <div className="eyebrow">{copy.servicespage_193}</div>
          <h1 className="page-title">{copy.servicespage_194}</h1>
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus size={17} />
          {tab ? copy.servicespage_195 : copy.servicespage_196}
        </Button>
      </div>
      <Tabs
        items={[copy.servicespage_197, copy.servicespage_198]}
        value={tab}
        onChange={setTab}
      />
      {resource.loading ? (
        <Skeleton />
      ) : resource.error ? (
        <ErrorState error={resource.error} retry={resource.reload} />
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>{tab ? copy.servicespage_199 : copy.servicespage_200}</th>
                <th>{tab ? copy.servicespage_201 : copy.servicespage_202}</th>
                {!tab && (
                  <>
                    <th>{copy.servicespage_203}</th>
                    <th>{copy.bookingpage_82}</th>
                  </>
                )}
                <th>{copy.servicespage_204}</th>
              </tr>
            </thead>
            <tbody>
              {(tab ? masters : services).map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      {tab === 1 && <Avatar name={item.name} />}
                      <b>{item.name}</b>
                    </div>
                  </td>
                  <td>
                    {"specialty" in item
                      ? item.specialty
                      : copy.servicespage_205(item.durationMin)}
                  </td>
                  {"price" in item && (
                    <>
                      <td>{money(item.price)}</td>
                      <td>{money(item.prepaymentAmount)}</td>
                    </>
                  )}
                  <td>
                    <div className="flex gap-1">
                      <button
                        className="icon-btn"
                        aria-label={copy.servicespage_206(item.name)}
                        onClick={() => setEditing(item)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-btn text-brand"
                        aria-label={copy.servicespage_207(item.name)}
                        onClick={() => setDeleting(item.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!(tab ? masters : services).length && (
            <EmptyState title={copy.servicespage_208} />
          )}
        </div>
      )}
      {editing && (
        <Modal
          title={
            editing === "new"
              ? tab
                ? copy.servicespage_209
                : copy.servicespage_210
              : copy.servicespage_211
          }
          onClose={() => setEditing(undefined)}
        >
          {tab ? (
            <MasterForm
              item={editing === "new" ? undefined : (editing as Master)}
              onSave={close}
            />
          ) : (
            <ServiceForm
              item={editing === "new" ? undefined : (editing as Service)}
              onSave={close}
            />
          )}
        </Modal>
      )}
      {deleting && (
        <Modal
          title={copy.servicespage_212}
          onClose={() => setDeleting(undefined)}
        >
          <p className="muted">{copy.servicespage_213}</p>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setDeleting(undefined)}>
              {copy.servicespage_214}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await (tab
                    ? api.deleteMaster(deleting)
                    : api.deleteService(deleting));
                  show(copy.servicespage_215);
                  setDeleting(undefined);
                  resource.reload();
                } catch (e) {
                  show(e instanceof Error ? e.message : copy.servicespage_216);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {copy.servicespage_217}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function ServiceForm({ item, onSave }: { item?: Service; onSave: () => void }) {
  const show = useToast((s) => s.show);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof serviceSchema>, unknown, ServiceValues>({
    resolver: zodResolver(serviceSchema),
    defaultValues: item || {
      name: "",
      price: 6000,
      durationMin: 60,
      prepaymentAmount: 2000,
    },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          await api.saveService({
            ...values,
            id: item?.id || crypto.randomUUID(),
            businessId: useApp.getState().user?.businessId || "",
          });
          show(copy.servicespage_218);
          onSave();
        } catch {
          show(copy.servicespage_219);
        }
      })}
    >
      {(["name", "price", "durationMin", "prepaymentAmount"] as const).map(
        (key, i) => (
          <label key={key}>
            {
              [
                copy.servicespage_220,
                copy.servicespage_221,
                copy.servicespage_222,
                copy.servicespage_223,
              ][i]
            }
            <Input
              type={i ? "number" : "text"}
              {...register(key)}
              aria-invalid={!!errors[key]}
            />
            {errors[key] && (
              <span className="field-error">{errors[key]?.message}</span>
            )}
          </label>
        ),
      )}
      <Button disabled={isSubmitting} type="submit">
        {copy.servicespage_224}
      </Button>
    </form>
  );
}
function MasterForm({ item, onSave }: { item?: Master; onSave: () => void }) {
  const show = useToast((s) => s.show);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof masterSchema>>({
    resolver: zodResolver(masterSchema),
    defaultValues: item || { name: "", specialty: "" },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          await api.saveMaster({
            ...values,
            id: item?.id || crypto.randomUUID(),
            businessId: useApp.getState().user?.businessId || "",
            avatar: "",
          });
          show(copy.servicespage_225);
          onSave();
        } catch {
          show(copy.servicespage_226);
        }
      })}
    >
      {(["name", "specialty"] as const).map((key, i) => (
        <label key={key}>
          {i ? copy.servicespage_201 : copy.servicespage_227}
          <input {...register(key)} />
          {errors[key] && (
            <span className="field-error">{errors[key]?.message}</span>
          )}
        </label>
      ))}
      <Button disabled={isSubmitting} type="submit">
        {copy.servicespage_224}
      </Button>
    </form>
  );
}
