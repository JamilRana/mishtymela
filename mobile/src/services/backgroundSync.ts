import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getPendingCount } from "@/db/database";
import { useAuthStore } from "@/stores/authStore";
import { useSyncStore } from "@/services/syncEngine";

export const BACKGROUND_SYNC_TASK = "MISHTY_MELA_BACKGROUND_TASK_SYNC";
const OLD_BACKGROUND_FETCH_TASK = "MISHTY_MELA_BACKGROUND_SYNC"; // registered by older app versions

TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    const auth = useAuthStore.getState();
    if (!auth.hydrated) {
      await auth.hydrate();
    }
    if (!useAuthStore.getState().isAuthenticated) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }
    if ((await getPendingCount()) > 0) {
      await useSyncStore.getState().syncNow();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundSync(): Promise<void> {
  try {
    // Clean up the task that the deprecated expo-background-fetch module registered.
    if (await TaskManager.isTaskRegisteredAsync(OLD_BACKGROUND_FETCH_TASK)) {
      await TaskManager.unregisterTaskAsync(OLD_BACKGROUND_FETCH_TASK);
    }
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) return;
    if (!(await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK))) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, { minimumInterval: 15 }); // minutes
    }
  } catch {
    // Background tasks are unavailable on some devices and simulators; foreground sync still works.
  }
}
