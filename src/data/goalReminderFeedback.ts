import * as Notifications from "expo-notifications";
import { supabase } from "../lib/supabase";

function localDateInTimezone(timezone: string, date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const value = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function recordReminderOpened(
  notification: Notifications.Notification,
  userId: string,
): Promise<void> {
  const data = notification.request.content.data;
  const goal = data?.goal;
  if (data?.type !== "daily-goal-reminder" ||
      !["food", "steps", "hydration", "sleep"].includes(String(goal))) return;

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
  const localDate = String(data.date || localDateInTimezone(timezone));
  const { error } = await supabase.from("goal_reminder_events").insert({
    user_id: userId,
    local_date: localDate,
    goal_key: String(goal),
    event_type: "opened",
    reminder_id: notification.request.identifier,
    scheduled_for: typeof data.scheduledFor === "string" ? data.scheduledFor : null,
    source: "notification_response",
  });
  if (error && error.code !== "23505") {
    console.error("[Vita Adaptive Reminders] Could not record opened event:", error.message);
  }
}

// Call this from AuthGate to handle taps that launched the app from a terminated state.
export async function recordInitialReminderResponse(userId: string): Promise<void> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return;
  await recordReminderOpened(response.notification, userId);
}
