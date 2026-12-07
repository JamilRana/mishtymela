import NetInfo from "@react-native-community/netinfo";
import { byName, mergeById, pullCursorParam, stripActive } from "@/services/snapshotMerge";
import type { Product } from "@/types/models";
import { AppState } from "react-native";
import { create } from "zustand";
import {
  getPendingCount,
  getPendingMutations,
  loadSnapshot,
  markMutationFailed,
  markMutationRejected,
  markMutationSynced,
  pruneSyncedMutations,
  withSnapshotLock,
  saveSnapshot,
  type CachedSnapshot,
} from "@/db/database";
import { useAuthStore } from "@/stores/authStore";

interface SyncState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastError: string | null;
  snapshot: CachedSnapshot;
  init: () => Promise<() => void>;
  refreshLocal: () => Promise<void>;
  syncNow: () => Promise<void>;
}

export const useSyncStore = create<SyncState>((set, get) => ({
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
  lastError: null,
  snapshot: {
    products: [],
    categories: [],
    accounts: [],
    txCategories: [],
    contacts: [],
    orders: [],
    daySession: null,
    todaySummary: { revenue: 0, collected: 0, due: 0, ordersCount: 0, expenses: 0 },
    lastSyncedAt: null,
  },

  refreshLocal: async () => {
    const [snapshot, pendingCount] = await Promise.all([loadSnapshot(), getPendingCount()]);
    set({ snapshot, pendingCount });
  },

  init: async () => {
    await get().refreshLocal();

    const state = await NetInfo.fetch();
    const initialOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
    set({ isOnline: initialOnline });

    if (initialOnline && useAuthStore.getState().isAuthenticated) {
      get().syncNow();
    }

    const unsubscribeNet = NetInfo.addEventListener((netState) => {
      const online = Boolean(netState.isConnected && netState.isInternetReachable !== false);
      const wasOffline = !get().isOnline;
      set({ isOnline: online });
      if (online && wasOffline && useAuthStore.getState().isAuthenticated) {
        get().syncNow();
      }
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && useAuthStore.getState().isAuthenticated) {
        get().syncNow();
      }
    });

    return () => {
      unsubscribeNet();
      appStateSub.remove();
    };
  },

  syncNow: async () => {
    const auth = useAuthStore.getState();
    if (!auth.isAuthenticated || !auth.token || get().isSyncing) return;

    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      set({ isOnline: false });
      return;
    }

    set({ isSyncing: true, lastError: null });
    try {
      // 1. Sliding 7-day token refresh if > 24h since last refresh
      if (auth.expiresAt) {
        const msLeft = new Date(auth.expiresAt).getTime() - Date.now();
        if (msLeft < 6 * 24 * 60 * 60 * 1000) {
          const refRes = await fetch(`${auth.apiUrl}/api/mobile/auth/refresh`, {
            method: "POST",
            headers: { Authorization: `Bearer ${auth.token}` },
          });
          if (refRes.status === 401) throw new Error("Session ended. Please log in again.");
          if (refRes.ok) {
            const refJson = await refRes.json();
            if (refJson.token) {
              await auth.updateToken(refJson.token, refJson.expiresAt);
            }
          }
        }
      }

      const activeToken = useAuthStore.getState().token;

      // 2. Push pending offline mutations in FIFO order
      const pending = await getPendingMutations();
      if (pending.length > 0) {
        const pushRes = await fetch(`${auth.apiUrl}/api/mobile/sync/push`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            mutations: pending.map((m) => ({
              idempotencyKey: m.idempotencyKey,
              type: m.type,
              createdAt: m.createdAt,
              payload: JSON.parse(m.payloadJson),
            })),
          }),
        });

        if (pushRes.status === 401) {
          throw new Error("Session expired. Please log in again when convenient.");
        }

        const pushData = await pushRes.json();
        if (pushData.success && Array.isArray(pushData.results)) {
          for (const r of pushData.results) {
            if (r.status === "synced" || r.status === "already_synced") {
              await markMutationSynced(r.idempotencyKey, r.refNo ?? null);
            } else if (r.status === "error") {
              // A permanent rejection will never succeed on retry: park it for a person to review.
              if (r.permanent) await markMutationRejected(r.idempotencyKey, r.error || "Rejected by the server");
              else await markMutationFailed(r.idempotencyKey, r.error || "Sync error");
            }
          }
        }
      }

      // 3. Pull fresh snapshot from Neon PostgreSQL
      const since = pullCursorParam(get().snapshot);
      const pullRes = await fetch(`${auth.apiUrl}/api/mobile/sync/pull${since ? `?since=${encodeURIComponent(since)}` : ""}`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });

      if (pullRes.status === 401) throw new Error("Session expired. Please log in again when convenient.");
      if (pullRes.ok) {
        const pullData = await pullRes.json();
        if (pullData.success) {
          const isDelta = pullData.mode === "delta";
          const serverTime: string = pullData.serverTime || new Date().toISOString();
          // Replace the local copy only when nothing is waiting to be sent. Otherwise the phone's own
          // unsynced sales would disappear from the screen until they sync.
          await withSnapshotLock(async () => {
            if ((await getPendingCount()) !== 0) return;
            const current = await loadSnapshot();
            const products = isDelta
              ? mergeById(current.products, pullData.products || [], byName)
              : stripActive<Product>(pullData.products || []);
            // A different number of active products means something was removed or missed: ask for everything next time.
            const countMatches = typeof pullData.productCount !== "number" || pullData.productCount === products.length;
            const nextSnap: CachedSnapshot = {
              products,
              categories: pullData.categories || [],
              accounts: pullData.accounts || [],
              txCategories: pullData.txCategories || [],
              contacts: pullData.contacts || [],
              orders: pullData.orders || [],
              daySession: pullData.daySession || null,
              todaySummary: pullData.todaySummary || { revenue: 0, collected: 0, due: 0, ordersCount: 0, expenses: 0 },
              lastSyncedAt: serverTime,
              pullCursor: countMatches ? serverTime : null,
              lastFullPullAt: isDelta ? current.lastFullPullAt ?? null : serverTime,
            };
            await saveSnapshot(nextSnap);
          });
        }
      }

      await pruneSyncedMutations();
      await get().refreshLocal();
      await auth.touchActivity();
    } catch (err: any) {
      set({ lastError: err?.message || "Sync failed" });
    } finally {
      set({ isSyncing: false });
    }
  },
}));
