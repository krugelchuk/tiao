import { create } from "zustand";
import type { BookingDraft, User, TokenTransaction } from "../types";
import { request } from "../services/http";
interface AppState {
  user: User | null;
  ready: boolean;
  authError: string;
  balance: number;
  transactions: TokenTransaction[];
  draft: BookingDraft | null;
  favorites: string[];
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
  updateUser: (data: Partial<User>) => Promise<void>;
  setDraft: (draft: BookingDraft | null) => void;
  refreshWallet: () => Promise<void>;
  toggleFavorite: (id: string) => void;
}
export const useApp = create<AppState>((set, get) => ({
  user: null,
  ready: false,
  authError: "",
  balance: 0,
  transactions: [],
  draft: null,
  favorites: [],
  setUser: (user) =>
    set({
      user,
      balance: user?.tokensBalance || 0,
      transactions: [],
      draft: null,
      favorites: [],
    }),
  bootstrap: async () => {
    set({ ready: false, authError: "" });
    try {
      const user = await request<User | null>("/auth/me");
      get().setUser(user);
      await get().refreshWallet();
    } catch (e) {
      set({ authError: e instanceof Error ? e.message : "Сервер недоступен" });
    } finally {
      set({ ready: true });
    }
  },
  login: async (email, password) => {
    const user = await request<User>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    get().setUser(user);
    await get().refreshWallet();
    return user;
  },
  logout: async () => {
    try {
      await request("/auth/logout", { method: "POST", body: "{}" });
      get().setUser(null);
    } catch (e) {
      useToast
        .getState()
        .show(e instanceof Error ? e.message : "Не удалось выйти");
      throw e;
    }
  },
  updateUser: async (data) => {
    const user = await request<User>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    set({ user });
  },
  setDraft: (draft) => set({ draft }),
  refreshWallet: async () => {
    if (get().user?.role !== "client") return;
    const wallet = await request<{
      balance: number;
      transactions: TokenTransaction[];
    }>("/wallet");
    set(wallet);
  },
  toggleFavorite: (id) =>
    set((state) => ({
      favorites: state.favorites.includes(id)
        ? state.favorites.filter((v) => v !== id)
        : [...state.favorites, id],
    })),
}));
interface ToastState {
  message: string;
  show: (message: string) => void;
  clear: () => void;
}
let timer: ReturnType<typeof setTimeout>;
export const useToast = create<ToastState>((set) => ({
  message: "",
  show: (message) => {
    clearTimeout(timer);
    set({ message });
    timer = setTimeout(() => set({ message: "" }), 4500);
  },
  clear: () => set({ message: "" }),
}));
