import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";

import { healthDataSource } from "./source";

type Props = {
  userId: string | null;
};

const MIN_SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Starts a best-effort health sync after authentication and retries when the
 * app returns to the foreground. iOS/Android do not guarantee exact-time work.
 */
export function HealthSyncCoordinator({ userId }: Props) {
  const inFlight = useRef(false);
  const lastSuccessfulSync = useRef(0);

  useEffect(() => {
    if (!userId) {
      lastSuccessfulSync.current = 0;
      return;
    }

    let mounted = true;

    const runSync = async (force = false) => {
      if (!mounted || inFlight.current) return;
      if (
        !force &&
        Date.now() - lastSuccessfulSync.current < MIN_SYNC_INTERVAL_MS
      ) {
        return;
      }

      const sync = healthDataSource.syncDeviceMetricsToStaging;
      if (!sync) return;

      inFlight.current = true;
      try {
        await sync();
        if (mounted) lastSuccessfulSync.current = Date.now();
      } catch (error) {
        // Keep the last-success timestamp unchanged so the next foreground
        // event can retry instead of treating a failed upload as complete.
        console.warn("[HealthSyncCoordinator] Device sync failed:", error);
      } finally {
        inFlight.current = false;
      }
    };

    void runSync(true);

    const onAppStateChange = (state: AppStateStatus) => {
      if (state === "active") void runSync(false);
    };
    const subscription = AppState.addEventListener("change", onAppStateChange);

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [userId]);

  return null;
}
