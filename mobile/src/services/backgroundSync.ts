import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import { getPendingCount } from "@/db/database";
import { useAuthStore } from "@/stores/authStore";
import { useSyncStore } from "@/services/syncEngine";

export const BACKGROUND_SYNC_TASK = "MISHTY_MELA_BACKGROUND_SYNC";

TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    const auth = useAuthStore.getState();
    if (!auth.hydrated) {
      await auth.hydrate();
    }
    if (!useAuthStore.getState().isAuthenticated) {
      return BackgroundFetch.BackgroundFetchResult.NoData;
    }

    const beforePending = await getPendingCount();
    await useSyncStore.getState().syncNow();
    const afterPending = await getPendingCount();

    return beforePending > afterPending
      ? BackgroundFetch.BackgroundFetchResult.NewData
      : BackgroundFetch.BackgroundFetchResult.NoData;
  } catch {
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

export async function registerBackgroundSync(): Promise<void> {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
    if (!isRegistered) {
      await BackgroundFetch.registerTaskAsync(BACKGROUND_SYNC_TASK, {
        minimumInterval: 15 * 60, // Android WorkManager minimum (15 minutes)
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
  } catch {
    // Ignore on environments where background fetch is unavailable (e.g. web/simulator)
  }
}
