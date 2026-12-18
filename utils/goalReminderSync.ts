import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { supabase } from "../src/lib/supabase";

export type GoalReminderProgress = {
  steps: { current: number; target: number };
  hydrationMl: { current: number; target: number };
  sleepMinutes: { current: number; target: number };
};

const SAMPLE_INTERVAL_MS = 15 * 60 * 1000;

function toNonNegativeInteger(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function localDateInTimezone(timezone: string, date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

async function recordCompletionOnce(
  userId: string,
  localDate: string,
  goal: "steps" | "hydration" | "sleep",
) {
  const { data, error } = await supabase
    .from("goal_reminder_events")
    .select("id")
    .eq("user_id", userId)
    .eq("local_date", localDate)
    .eq("goal_key", goal)
    .eq("event_type", "completed")
    .limit(1);
  if (error) throw error;
  if (data?.length) return;

  const { error: insertError } = await supabase.from("goal_reminder_events").insert({
    user_id: userId,
    local_date: localDate,
    goal_key: goal,
    event_type: "completed",
    source: "progress_sync",
  });
  if (insertError) throw insertError;
}

export async function syncGoalReminderProgress(
  progress: GoalReminderProgress,
): Promise<void> {
  try {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!user) return;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId ??
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    if (!projectId) throw new Error("Missing Expo project ID");

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("goal-reminders", {
        name: "Vīta Goal Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 250, 150, 250],
      });
    }

    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    const now = new Date();
    const localDate = localDateInTimezone(timezone, now);

    const { error: deviceError } = await supabase.from("goal_reminder_devices").upsert({
      user_id: user.id,
      expo_push_token: tokenResult.data,
      timezone,
      updated_at: now.toISOString(),
    }, { onConflict: "user_id" });
    if (deviceError) throw new Error(`Device registration failed: ${deviceError.message}`);

    const { error: settingsError } = await supabase.from("goal_reminder_settings").upsert(
      { user_id: user.id },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
    if (settingsError) throw new Error(`Reminder settings initialization failed: ${settingsError.message}`);

    const normalized = {
      steps_current: toNonNegativeInteger(progress.steps.current),
      steps_target: toNonNegativeInteger(progress.steps.target),
      hydration_ml_current: toNonNegativeInteger(progress.hydrationMl.current),
      hydration_ml_target: toNonNegativeInteger(progress.hydrationMl.target),
      sleep_minutes_current: toNonNegativeInteger(progress.sleepMinutes.current),
      sleep_minutes_target: toNonNegativeInteger(progress.sleepMinutes.target),
    };

    // Preserve the existing progress table contract used by the current Edge Function.
    const { error: progressError } = await supabase.from("goal_reminder_progress").upsert({
      user_id: user.id,
      local_date: localDate,
      ...normalized,
      updated_at: now.toISOString(),
    }, { onConflict: "user_id" });
    if (progressError) throw new Error(`Progress sync failed: ${progressError.message}`);

    // Append a learning sample only when values change or the last sample is at least 15 min old.
    const { data: lastSamples, error: sampleReadError } = await supabase
      .from("goal_progress_samples")
      .select("sampled_at, steps_current, steps_target, hydration_ml_current, hydration_ml_target, sleep_minutes_current, sleep_minutes_target")
      .eq("user_id", user.id)
      .eq("local_date", localDate)
      .order("sampled_at", { ascending: false })
      .limit(1);
    if (sampleReadError) throw sampleReadError;

    const last = lastSamples?.[0];
    const changed = !last ||
      last.steps_current !== normalized.steps_current ||
      last.steps_target !== normalized.steps_target ||
      last.hydration_ml_current !== normalized.hydration_ml_current ||
      last.hydration_ml_target !== normalized.hydration_ml_target ||
      last.sleep_minutes_current !== normalized.sleep_minutes_current ||
      last.sleep_minutes_target !== normalized.sleep_minutes_target;
    const oldEnough = !last || now.getTime() - new Date(last.sampled_at).getTime() >= SAMPLE_INTERVAL_MS;

    if (changed || oldEnough) {
      const { error: sampleInsertError } = await supabase.from("goal_progress_samples").insert({
        user_id: user.id,
        local_date: localDate,
        sampled_at: now.toISOString(),
        ...normalized,
      });
      if (sampleInsertError) throw sampleInsertError;
    }

    if (normalized.steps_target > 0 && normalized.steps_current >= normalized.steps_target) {
      await recordCompletionOnce(user.id, localDate, "steps");
    }
    if (normalized.hydration_ml_target > 0 && normalized.hydration_ml_current >= normalized.hydration_ml_target) {
      await recordCompletionOnce(user.id, localDate, "hydration");
    }
    if (normalized.sleep_minutes_target > 0 && normalized.sleep_minutes_current >= normalized.sleep_minutes_target) {
      await recordCompletionOnce(user.id, localDate, "sleep");
    }
  } catch (error) {
    console.error("[Vita Adaptive Reminders] Sync failed:", error);
    throw error;
  }
}
