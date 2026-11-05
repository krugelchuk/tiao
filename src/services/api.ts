import type {
  Business,
  Service,
  Master,
  Booking,
  Review,
  Referral,
  Plan,
  Slot,
  BookingDraft,
  User,
} from "../types";
import { request } from "./http";
import { useApp } from "../store";
export interface Analytics {
  days: number;
  total: number;
  completed: number;
  noShow: number;
  cancelled: number;
  revenue: number;
  noShowRate: number;
  lostRevenue: number;
  chart: {
    date: string;
    revenue: number;
    completed: number;
    noShow: number;
    cancelled: number;
  }[];
}
export interface SuggestedBusiness extends Business {
  matchedService: {
    id: string;
    name: string;
    price: number;
    durationMin: number;
  } | null;
  priceDifference?: number;
}
export interface Suggestion {
  mode: "rules" | "ai";
  provider?: "gemini" | "compatible" | null;
  notice: string;
  message: string;
  results: SuggestedBusiness[];
  alternatives: SuggestedBusiness[];
  chips: string[];
  actions: { label: string; message: string }[];
  filters: Record<string, unknown>;
}
export interface Config {
  demo: boolean;
  tokenRate: number;
  city: string;
  ai: boolean;
  aiProvider?: "gemini" | "compatible" | null;
  places: boolean;
}
const post = <T>(path: string, body: unknown = {}) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) });
export const api = {
  config: () => request<Config>("/config"),
  register: async (values: Record<string, unknown>) => {
    const user = await post<User>("/auth/register", values);
    useApp.getState().setUser(user);
    await useApp.getState().refreshWallet();
    return user;
  },
  businesses: () => request<Business[]>("/businesses"),
  services: () => request<Service[]>("/services"),
  masters: () => request<Master[]>("/masters"),
  reviews: () => request<Review[]>("/reviews"),
  bookings: () => request<Booking[]>("/bookings"),
  referrals: () => request<Referral[]>("/referrals"),
  plans: () => request<Plan[]>("/plans"),
  slots: (masterId: string, date: string, serviceId = "") =>
    request<Slot[]>(
      `/slots?${new URLSearchParams({ masterId, date, serviceId })}`,
    ),
  pay: async (draft: BookingDraft, fail = false) => {
    const b = await post<Booking>("/bookings", { ...draft, fail });
    useApp.getState().setDraft(null);
    await useApp.getState().refreshWallet();
    return b;
  },
  cancel: async (id: string) => {
    const r = await post<{ refunded: boolean }>(`/bookings/${id}/cancel`);
    await useApp.getState().refreshWallet();
    return r;
  },
  markBooking: (id: string, status: "completed" | "no_show") =>
    post(`/bookings/${id}/status`, { status }),
  saveService: (s: Service) => post("/services", s),
  deleteService: (id: string) =>
    request(`/services/${id}`, { method: "DELETE", body: "{}" }),
  saveMaster: (m: Master) => post("/masters", m),
  deleteMaster: (id: string) =>
    request(`/masters/${id}`, { method: "DELETE", body: "{}" }),
  saveSettings: (data: Record<string, unknown>) => post("/settings", data),
  settings: () => request<Record<string, unknown>>("/settings"),
  choosePlan: (id: string) => post("/plan", { id }),
  currentPlan: () => request<string>("/plan"),
  topup: async (amount: number, requestId: string) => {
    await post("/wallet/topup", { amount, requestId });
    await useApp.getState().refreshWallet();
  },
  invite: (masterId: string, email: string) =>
    post<{ code: string; expires: number; email: string }>("/invites", {
      masterId,
      email,
    }),
  analytics: (days: number) => request<Analytics>(`/analytics?days=${days}`),
  assistant: (message: string, history: string[] = []) =>
    post<Suggestion>("/assistant", { message, history }),
  places: (q: string) =>
    request<{
      enabled: boolean;
      message: string;
      items: { id: string; name: string; address: string; url: string }[];
    }>(`/places?q=${encodeURIComponent(q)}`),
};
