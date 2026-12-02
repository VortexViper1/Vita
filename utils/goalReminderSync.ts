import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { supabase } from "../src/lib/supabase";
import Constants from "expo-constants";

export type GoalReminderProgress = {
  steps: { current: number; target: number };
  hydrationMl: { current: number; target: number };
  sleepMinutes: { current: number; target: number };
};

function toNonNegativeInteger(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export async function syncGoalReminderProgress(
  progress: GoalReminderProgress
): Promise<void> {
  console.log("[Vita Reminders] Sync started");

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    console.log("[Vita Reminders] User:", user?.id ?? "Not logged in");
    console.log("[Vita Reminders] Auth error:", userError?.message ?? null);

    if (userError || !user) {
      console.warn("[Vita Reminders] Cannot sync without an authenticated user");
      return;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId ??
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

    if (!projectId) {
      throw new Error("Missing Expo project ID");
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      permission = await Notifications.requestPermissionsAsync();
    }

    console.log("[Vita Reminders] Permission:", permission.status);
    if (!permission.granted) {
      console.warn("[Vita Reminders] Notification permission not granted");
      return;
    }

    // Android notification channels must exist before notifications use them.
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("goal-reminders", {
        name: "Vīta Goal Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250, 150, 250],
      });
    }

    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    const pushToken = tokenResult.data;

    if (!pushToken) throw new Error("Expo push token was empty");
    console.log("[Vita Reminders] Push token: Obtained successfully");

    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

    const deviceResult = await supabase
      .from("goal_reminder_devices")
      .upsert(
        {
          user_id: user.id,
          expo_push_token: pushToken,
          timezone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (deviceResult.error) {
      throw new Error(`Could not register push token: ${deviceResult.error.message}`);
    }
    console.log("[Vita Reminders] Device registration: Success");

    const now = new Date();
    const localDate = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const progressResult = await supabase
      .from("goal_reminder_progress")
      .upsert(
        {
          user_id: user.id,
          local_date: localDate,
          steps_current: toNonNegativeInteger(progress.steps.current),
          steps_target: toNonNegativeInteger(progress.steps.target),
          hydration_ml_current: toNonNegativeInteger(progress.hydrationMl.current),
          hydration_ml_target: toNonNegativeInteger(progress.hydrationMl.target),
          sleep_minutes_current: toNonNegativeInteger(progress.sleepMinutes.current),
          sleep_minutes_target: toNonNegativeInteger(progress.sleepMinutes.target),
          updated_at: now.toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (progressResult.error) {
      throw new Error(`Could not sync goal progress: ${progressResult.error.message}`);
    }

    console.log("[Vita Reminders] Progress sync: Success");
    console.log("[Vita Reminders] Sync completed successfully");
  } catch (error) {
    console.error("[Vita Reminders] Sync failed:", error);
    throw error;
  }
}
