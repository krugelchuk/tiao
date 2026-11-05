import { copy } from "../i18n/ru";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Coins, Gift, CalendarDays, LogOut } from "lucide-react";
import { useApp, useToast } from "../store";
import { Avatar, Button, Input, Select } from "../components/ui";
import { ru } from "../i18n/ru";
const schema = z.object({
  name: z.string().trim().min(2, copy.servicespage_191),
  email: z.string().email(copy.profile_408),
  phone: z
    .string()
    .min(10, copy.profile_409)
    .regex(/^[+\d\s()-]+$/, copy.profile_410),
  district: z.string(),
  category: z.string(),
});
export function Profile() {
  const { user, updateUser, logout, balance } = useApp();
  const show = useToast((s) => s.show);
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: user || undefined,
  });
  return (
    <div className="container page narrow">
      <h1 className="page-title">{copy.profile_411}</h1>
      <div className="profile-user">
        <Avatar name={user?.name || ""} />
        <div>
          <h2>{user?.name}</h2>
          <p className="muted">{copy.profile_412}</p>
        </div>
      </div>
      <div className="account-links">
        <Link to="/me/bookings">
          <CalendarDays />
          {copy.layout_15}
        </Link>
        <Link to="/me/wallet">
          <Coins />
          {balance}
          {copy.profile_413}
        </Link>
        <Link to="/me/referrals">
          <Gift />
          {copy.layout_20}
        </Link>
      </div>
      <form
        className="panel form-stack"
        onSubmit={handleSubmit(async (values) => {
          try {
            await updateUser(values);
            show(copy.profile_414);
          } catch (e) {
            show((e as Error).message);
          }
        })}
      >
        <h2>{copy.profile_415}</h2>
        {(["name", "email", "phone"] as const).map((key, i) => (
          <label key={key}>
            {[copy.servicespage_227, "Email", copy.profile_416][i]}
            <Input {...register(key)} aria-invalid={!!errors[key]} />
            {errors[key] && (
              <span className="field-error">{errors[key]?.message}</span>
            )}
          </label>
        ))}
        <hr />
        <h2>{copy.profile_417}</h2>
        <p className="muted">{copy.profile_418}</p>
        <label>
          {copy.searchpage_268}
          <Select {...register("district")}>
            {ru.districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </Select>
        </label>
        <label>
          {copy.profile_419}
          <Select {...register("category")}>
            {ru.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </label>
        <Button type="submit">{copy.settingspage_240}</Button>
      </form>
      <Button
        variant="ghost"
        className="mt-5"
        onClick={async () => {
          try {
            await logout();
            navigate("/");
          } catch {
            /* toast in store */
          }
        }}
      >
        <LogOut size={17} />
        {copy.profile_420}
      </Button>
    </div>
  );
}
