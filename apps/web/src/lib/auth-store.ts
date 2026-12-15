import { create } from 'zustand';
import {
  setAccessToken,
  authRefresh,
  logout as apiLogout,
  setAuthFailedHandler,
  type AuthPayload,
} from './api.js';
import type { SafeUser } from './types.js';

interface AuthState {
  user: SafeUser | null;
  booted: boolean;
  setAuth: (payload: AuthPayload) => void;
  /** Perbarui data user di memori (mis. setelah edit profil) tanpa login ulang. */
  setUser: (user: SafeUser) => void;
  clear: () => void;
  logout: () => Promise<void>;
  boot: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  booted: false,
  setAuth: (payload) => {
    setAccessToken(payload.accessToken);
    set({ user: payload.user, booted: true });
  },
  setUser: (user) => {
    set({ user, booted: true });
  },
  clear: () => {
    setAccessToken(null);
    set({ user: null, booted: true });
  },
  logout: async () => {
    setAccessToken(null);
    set({ user: null, booted: true });
    await apiLogout();
  },
  boot: async () => {
    const payload = await authRefresh();
    if (payload) {
      setAccessToken(payload.accessToken);
      set({ user: payload.user, booted: true });
    } else {
      setAccessToken(null);
      set({ user: null, booted: true });
    }
  },
}));

export function bindAuthFailure(): void {
  setAuthFailedHandler(() => {
    useAuthStore.getState().clear();
  });
}
