import * as SecureStore from "expo-secure-store";
import { clearLocalData } from "@/db/database";
import { create } from "zustand";
import type { AuthUser, OrganizationInfo } from "@/types/models";

const AUTH_STORAGE_KEY = "mishty_mela_mobile_auth_v1";
const API_URL_STORAGE_KEY = "mishty_mela_api_url_v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredAuth {
  token: string;
  expiresAt: string;
  lastActiveAt: string;
  user: AuthUser;
  organization: OrganizationInfo | null;
}

interface AuthState {
  hydrated: boolean;
  isAuthenticated: boolean;
  token: string | null;
  expiresAt: string | null;
  lastActiveAt: string | null;
  user: AuthUser | null;
  organization: OrganizationInfo | null;
  apiUrl: string;
  setApiUrl: (url: string) => Promise<void>;
  hydrate: () => Promise<void>;
  loginSuccess: (data: {
    token: string;
    expiresAt: string;
    user: AuthUser;
    organization: OrganizationInfo | null;
  }) => Promise<void>;
  touchActivity: () => Promise<void>;
  updateToken: (token: string, expiresAt: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  isAuthenticated: false,
  token: null,
  expiresAt: null,
  lastActiveAt: null,
  user: null,
  organization: null,
  apiUrl: "https://shop-nu-opal.vercel.app",

  setApiUrl: async (url: string) => {
    const clean = url.trim().replace(/\/+$/, "");
    await SecureStore.setItemAsync(API_URL_STORAGE_KEY, clean);
    set({ apiUrl: clean });
  },

  hydrate: async () => {
    try {
      const savedUrl = await SecureStore.getItemAsync(API_URL_STORAGE_KEY);
      const raw = await SecureStore.getItemAsync(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed: StoredAuth = JSON.parse(raw);
        const lastActive = new Date(parsed.lastActiveAt).getTime();
        const inactiveExpired = Date.now() - lastActive > SEVEN_DAYS_MS;
        if (!inactiveExpired && parsed.token && parsed.user) {
          set({
            hydrated: true,
            isAuthenticated: true,
            token: parsed.token,
            expiresAt: parsed.expiresAt,
            lastActiveAt: new Date().toISOString(),
            user: parsed.user,
            organization: parsed.organization,
            apiUrl: savedUrl || get().apiUrl,
          });
          return;
        }
      }
      set({
        hydrated: true,
        isAuthenticated: false,
        apiUrl: savedUrl || get().apiUrl,
      });
    } catch {
      set({ hydrated: true, isAuthenticated: false });
    }
  },

  loginSuccess: async ({ token, expiresAt, user, organization }) => {
    const now = new Date().toISOString();
    const payload: StoredAuth = {
      token,
      expiresAt,
      lastActiveAt: now,
      user,
      organization,
    };
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(payload));
    set({
      isAuthenticated: true,
      token,
      expiresAt,
      lastActiveAt: now,
      user,
      organization,
    });
  },

  touchActivity: async () => {
    const { token, expiresAt, user, organization } = get();
    if (!token || !user) return;
    const now = new Date().toISOString();
    const payload: StoredAuth = {
      token,
      expiresAt: expiresAt || new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
      lastActiveAt: now,
      user,
      organization,
    };
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(payload));
    set({ lastActiveAt: now });
  },

  updateToken: async (token, expiresAt) => {
    const { user, organization } = get();
    if (!user) return;
    const now = new Date().toISOString();
    const payload: StoredAuth = {
      token,
      expiresAt,
      lastActiveAt: now,
      user,
      organization,
    };
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(payload));
    set({ token, expiresAt, lastActiveAt: now });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY);
    await clearLocalData(); // the next person to sign in must not inherit this user's data or pending sales
    set({
      isAuthenticated: false,
      token: null,
      expiresAt: null,
      lastActiveAt: null,
      user: null,
      organization: null,
    });
  },
}));
