import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const cronSecret = Deno.env.get("GOAL_REMINDER_CRON_SECRET") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type GoalKey = "food" | "steps" | "hydration" | "sleep";
type ReminderProgress = {
  steps_current: number;
  steps_target: number;
  hydration_ml_current: number;
  hydration_ml_target: number;
  sleep_minutes_current: number;
  sleep_minutes_target: number;
};
type Device = { user_id: string; expo_push_token: string | null; timezone: string | null };
type Settings = {
  enabled: boolean;
  quiet_start: string;
  quiet_end: string;
  max_daily_reminders: number;
  min_interval_minutes: number;
};
type Sample = {
  local_date: string;
  sampled_at: string;
  steps_current: number;
  steps_target: number;
  hydration_ml_current: number;
  hydration_ml_target: number;
  sleep_minutes_current: number;
  sleep_minutes_target: number;
};
type Event = { goal_key: GoalKey; event_type: string; recorded_at: string; local_date: string };
type Prediction = { minute: number; confidence: number; reason: string };

function localParts(timezone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = (key: string) => parts.find((p) => p.type === key)?.value ?? "";
  return { date: `${value("year")}-${value("month")}-${value("day")}`, hour: Number(value("hour")), minute: Number(value("minute")) };
}

function localMinute(timestamp: string, timezone: string): number {
  const p = localParts(timezone, new Date(timestamp));
  return p.hour * 60 + p.minute;
}

function utcAtLocalMinute(date: string, timezone: string, minute: number): string {
  return new Date(zonedMidnightUtc(date, timezone) + minute * 60_000).toISOString();
}

function nextDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
}

function zonedMidnightUtc(date: string, timezone: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  let guess = target;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  for (let i = 0; i < 2; i++) {
    const parts = formatter.formatToParts(new Date(guess));
    const n = (key: string) => Number(parts.find((p) => p.type === key)?.value ?? 0);
    const represented = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
    guess += target - represented;
  }
  return guess;
}

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }
function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
function parseClock(value: string, fallback: number): number {
  const match = /^(\d{2}):(\d{2})/.exec(value ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : fallback;
}
function inQuietWindow(minute: number, start: number, end: number): boolean {
  return start > end ? minute >= start || minute < end : minute >= start && minute < end;
}
function applyQuietHours(minute: number, settings: Settings): number {
  const quietStart = parseClock(settings.quiet_start, 21 * 60 + 30);
  const quietEnd = parseClock(settings.quiet_end, 8 * 60);
  let result = minute;
  if (quietStart > quietEnd) {
    if (result >= quietStart) result = Math.min(21 * 60, quietStart - 30);
    else if (result < quietEnd) result = quietEnd;
  } else if (inQuietWindow(result, quietStart, quietEnd)) {
    result = quietEnd;
  }
  // General safety window: no adaptive reminders before 08:00 or after 21:00.
  result = clamp(result, 8 * 60, 21 * 60);
  return result;
}

function completionTimes(samples: Sample[], goal: Exclude<GoalKey, "food">, timezone: string): number[] {
  const fields = goal === "steps"
    ? ["steps_current", "steps_target"] as const
    : goal === "hydration"
      ? ["hydration_ml_current", "hydration_ml_target"] as const
      : ["sleep_minutes_current", "sleep_minutes_target"] as const;
  const sorted = [...samples].sort((a, b) => new Date(a.sampled_at).getTime() - new Date(b.sampled_at).getTime());
  const byDate = new Map<string, number>();
  for (const sample of sorted) {
    const current = Number(sample[fields[0]]) || 0;
    const target = Number(sample[fields[1]]) || 0;
    if (target > 0 && current >= target && !byDate.has(sample.local_date)) {
      byDate.set(sample.local_date, localMinute(sample.sampled_at, timezone));
    }
  }
  return [...byDate.values()];
}

function predictReminderTime(
  goal: GoalKey,
  samples: Sample[],
  events: Event[],
  timezone: string,
  settings: Settings,
): Prediction {
  // Cold-start times are fallbacks only, not fixed schedules.
  const fallback: Record<GoalKey, number> = {
    food: 12 * 60 + 30,
    steps: 17 * 60,
    hydration: 15 * 60,
    sleep: 20 * 60 + 15,
  };
  const completions = goal === "food" ? [] : completionTimes(samples, goal, timezone);
  const goalEvents = events.filter((e) => e.goal_key === goal);
  const opened = goalEvents.filter((e) => e.event_type === "opened");
  const completed = goalEvents.filter((e) => e.event_type === "completed");
  const successfulOpenMinutes = opened.filter((open) =>
    completed.some((done) => done.local_date === open.local_date &&
      new Date(done.recorded_at).getTime() >= new Date(open.recorded_at).getTime() &&
      new Date(done.recorded_at).getTime() - new Date(open.recorded_at).getTime() <= 2 * 60 * 60 * 1000)
  ).map((e) => localMinute(e.recorded_at, timezone));

  const successMedian = median(successfulOpenMinutes);
  const completionMedian = median(completions);
  let predicted = fallback[goal];
  let confidence = 0.12;
  let reason = "cold_start_fallback";

  if (successMedian !== null && successfulOpenMinutes.length >= 2) {
    predicted = successMedian;
    if (completionMedian !== null && completions.length >= 2) {
      // Hybrid: observed successful interaction time + completion-time lead indicator.
      predicted = Math.round(successMedian * 0.65 + clamp(completionMedian - 60, 8 * 60, 20 * 60) * 0.35);
    }
    confidence = Math.min(0.95, 0.55 + successfulOpenMinutes.length * 0.07);
    reason = "successful_open_and_completion_pattern";
  } else if (completionMedian !== null && completions.length >= 3) {
    predicted = Math.round(completionMedian - 60);
    confidence = Math.min(0.78, 0.35 + completions.length * 0.06);
    reason = "seven_day_completion_pattern";
  } else if (completionMedian !== null) {
    predicted = Math.round(fallback[goal] * 0.65 + (completionMedian - 60) * 0.35);
    confidence = 0.25 + completions.length * 0.05;
    reason = "early_completion_pattern";
  }

  return { minute: applyQuietHours(clamp(predicted, 8 * 60, 21 * 60), settings), confidence, reason };
}

function formatNumber(value: number): string {
  return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString("en-IN");
}
function buildReminder(goal: GoalKey, progress: ReminderProgress | null): { title: string; body: string } | null {
  if (goal === "food") return {
    title: "Mama, food log chesava? 🍱",
    body: "Ivvala inka food log cheyyaledu ra! Nee meals Anthrop lo add cheyyi mama. Nutrition track cheddam! 💪",
  };
  if (!progress) return null;
  if (goal === "steps") {
    const current = Math.max(0, Number(progress.steps_current) || 0);
    const target = Math.max(0, Number(progress.steps_target) || 0);
    if (target <= 0 || current >= target) return null;
    return { title: "Mama, steps ekkada? 😂", body: `Ivvala ${formatNumber(current)} / ${formatNumber(target)} steps ae ayyayi ra! Inka ${formatNumber(target - current)} steps veyyi mama. Let's go! 👟` };
  }
  if (goal === "hydration") {
    const current = Math.max(0, Number(progress.hydration_ml_current) || 0);
    const target = Math.max(0, Number(progress.hydration_ml_target) || 0);
    if (target <= 0 || current >= target) return null;
    return { title: "Mama, water taagava? 💧😂", body: `Ivvala ${formatNumber(current)} ml ae taagavu ra. Inka ${formatNumber(target - current)} ml goal migilindi mama. Water break teesko! 💦` };
  }
  const current = Math.max(0, Number(progress.sleep_minutes_current) || 0);
  const target = Math.max(0, Number(progress.sleep_minutes_target) || 0);
  if (target <= 0 || current >= target) return null;
  return { title: "Mama, rest kuda important ra! 🌙", body: "Nee sleep goal inka complete kaaledu. Avakasam unte konchem early ga paduko mama. 😴" };
}

async function getFoodLogged(supabase: ReturnType<typeof createClient>, userId: string, date: string, timezone: string) {
  const start = new Date(zonedMidnightUtc(date, timezone)).toISOString();
  const end = new Date(zonedMidnightUtc(nextDate(date), timezone)).toISOString();
  const { data, error } = await supabase.from("food_logs").select("id")
    .eq("user_id", userId).gte("consumed_at", start).lt("consumed_at", end).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders });
  if (!supabaseUrl || !serviceRoleKey) return Response.json({ error: "Server environment is not configured" }, { status: 500, headers: corsHeaders });

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const result = { checked: 0, scheduled: 0, sent: 0, skipped: 0, errors: 0 };

  try {
    const { data: devices, error: deviceError } = await supabase.from("goal_reminder_devices").select("user_id, expo_push_token, timezone");
    if (deviceError) throw deviceError;

    for (const device of (devices ?? []) as Device[]) {
      result.checked++;
      if (!device.expo_push_token) { result.skipped++; continue; }
      const timezone = device.timezone || "Asia/Kolkata";
      let nowLocal: ReturnType<typeof localParts>;
      try { nowLocal = localParts(timezone); }
      catch (e) { result.errors++; console.error("Invalid timezone", device.user_id, e); continue; }

      const { data: settingsRow, error: settingsError } = await supabase.from("goal_reminder_settings").select("enabled, quiet_start, quiet_end, max_daily_reminders, min_interval_minutes").eq("user_id", device.user_id).maybeSingle();
      if (settingsError) { result.errors++; console.error("Settings lookup failed", device.user_id, settingsError); continue; }
      const settings: Settings = {
        enabled: settingsRow?.enabled ?? true,
        quiet_start: settingsRow?.quiet_start ?? "21:30:00",
        quiet_end: settingsRow?.quiet_end ?? "08:00:00",
        max_daily_reminders: settingsRow?.max_daily_reminders ?? 4,
        min_interval_minutes: settingsRow?.min_interval_minutes ?? 120,
      };
      if (!settings.enabled) { result.skipped++; continue; }

      const { data: progressRow, error: progressError } = await supabase.from("goal_reminder_progress")
        .select("steps_current, steps_target, hydration_ml_current, hydration_ml_target, sleep_minutes_current, sleep_minutes_target")
        .eq("user_id", device.user_id).maybeSingle();
      if (progressError) { result.errors++; console.error("Progress lookup failed", device.user_id, progressError); continue; }
      const progress = progressRow as ReminderProgress | null;

      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const [sampleResult, eventResult] = await Promise.all([
        supabase.from("goal_progress_samples").select("local_date, sampled_at, steps_current, steps_target, hydration_ml_current, hydration_ml_target, sleep_minutes_current, sleep_minutes_target").eq("user_id", device.user_id).gte("sampled_at", since).order("sampled_at", { ascending: true }),
        supabase.from("goal_reminder_events").select("goal_key, event_type, recorded_at, local_date").eq("user_id", device.user_id).gte("recorded_at", since).in("event_type", ["opened", "completed"]),
      ]);
      if (sampleResult.error || eventResult.error) { result.errors++; console.error("Learning data lookup failed", device.user_id, sampleResult.error ?? eventResult.error); continue; }
      const samples = (sampleResult.data ?? []) as Sample[];
      const events = (eventResult.data ?? []) as Event[];

      let foodLogged = false;
      try { foodLogged = await getFoodLogged(supabase, device.user_id, nowLocal.date, timezone); }
      catch (e) { result.errors++; console.error("Food log lookup failed", device.user_id, e); continue; }

      const goals: GoalKey[] = ["food", "steps", "hydration", "sleep"];
      for (const goal of goals) {
        const isComplete = goal === "food" ? foodLogged : Boolean(progress && (
          goal === "steps" ? Number(progress.steps_target) > 0 && Number(progress.steps_current) >= Number(progress.steps_target)
            : goal === "hydration" ? Number(progress.hydration_ml_target) > 0 && Number(progress.hydration_ml_current) >= Number(progress.hydration_ml_target)
              : Number(progress.sleep_minutes_target) > 0 && Number(progress.sleep_minutes_current) >= Number(progress.sleep_minutes_target)
        ));
        if (isComplete) {
          // Record completion once per local day; used to learn successful reminder windows.
          const { data: existingCompletion } = await supabase.from("goal_reminder_events").select("id").eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("goal_key", goal).eq("event_type", "completed").limit(1);
          if (!existingCompletion?.length) await supabase.from("goal_reminder_events").insert({ user_id: device.user_id, local_date: nowLocal.date, goal_key: goal, event_type: "completed", source: "goal_check" });
          result.skipped++;
          continue;
        }

        const { data: alreadySent, error: sentLookupError } = await supabase.from("goal_reminder_events").select("id").eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("goal_key", goal).in("event_type", ["reserved", "sent"]).limit(1);
        if (sentLookupError) { result.errors++; continue; }
        if (alreadySent?.length) { result.skipped++; continue; }

        let { data: schedule } = await supabase.from("goal_reminder_schedule").select("scheduled_for, confidence, model_reason").eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("goal_key", goal).maybeSingle();
        if (!schedule) {
          const prediction = predictReminderTime(goal, samples, events, timezone, settings);
          const midnight = zonedMidnightUtc(nowLocal.date, timezone);
          let minute = prediction.minute;
          const currentMinute = nowLocal.hour * 60 + nowLocal.minute;
          // If the first cron run occurs after the predicted time, move the cold schedule
          // forward by 10 minutes rather than sending an unexpectedly late reminder.
          if (currentMinute > minute) minute = applyQuietHours(clamp(currentMinute + 10, 8 * 60, 21 * 60), settings);
          const scheduledFor = new Date(midnight + minute * 60_000).toISOString();
          const { data: inserted, error: insertScheduleError } = await supabase.from("goal_reminder_schedule").upsert({
            user_id: device.user_id, local_date: nowLocal.date, goal_key: goal,
            scheduled_for: scheduledFor, confidence: prediction.confidence,
            model_reason: prediction.reason, model_version: "hybrid-v1",
          }, { onConflict: "user_id,local_date,goal_key", ignoreDuplicates: true }).select("scheduled_for, confidence, model_reason").maybeSingle();
          if (insertScheduleError) { result.errors++; console.error("Schedule save failed", device.user_id, goal, insertScheduleError); continue; }
          schedule = inserted;
          result.scheduled++;
        }
        if (!schedule) { result.skipped++; continue; }

        let scheduledMinute = localMinute(schedule.scheduled_for, timezone);
        const currentMinute = nowLocal.hour * 60 + nowLocal.minute;
        if (currentMinute < scheduledMinute) { result.skipped++; continue; }
        if (currentMinute > scheduledMinute + 90) {
          // Recover from a missed cron window while keeping the recommendation in today's safe window.
          if (currentMinute >= 20 * 60 + 50) { result.skipped++; continue; }
          scheduledMinute = applyQuietHours(clamp(currentMinute + 10, 8 * 60, 21 * 60), settings);
          const replacementTime = utcAtLocalMinute(nowLocal.date, timezone, scheduledMinute);
          const { error: rescheduleError } = await supabase.from("goal_reminder_schedule")
            .update({ scheduled_for: replacementTime, model_reason: `${schedule.model_reason}_missed_window_retry` })
            .eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("goal_key", goal);
          if (rescheduleError) { result.errors++; continue; }
          result.skipped++;
          continue;
        }

        const { count: sentCount, error: countError } = await supabase.from("goal_reminder_events").select("id", { count: "exact", head: true }).eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("event_type", "sent");
        if (countError) { result.errors++; continue; }
        if ((sentCount ?? 0) >= settings.max_daily_reminders) { result.skipped++; continue; }

        const { data: lastSentRows } = await supabase.from("goal_reminder_events").select("recorded_at").eq("user_id", device.user_id).eq("event_type", "sent").order("recorded_at", { ascending: false }).limit(1);
        if (lastSentRows?.[0] && Date.now() - new Date(lastSentRows[0].recorded_at).getTime() < settings.min_interval_minutes * 60_000) {
          const earliest = new Date(new Date(lastSentRows[0].recorded_at).getTime() + settings.min_interval_minutes * 60_000);
          const earliestLocal = localParts(timezone, earliest);
          let retryMinute = earliestLocal.hour * 60 + earliestLocal.minute;
          if (earliestLocal.date !== nowLocal.date) { result.skipped++; continue; }
          if (retryMinute <= currentMinute) retryMinute = currentMinute + 10;
          if (retryMinute <= 21 * 60) {
            const retryTime = utcAtLocalMinute(nowLocal.date, timezone, applyQuietHours(retryMinute, settings));
            await supabase.from("goal_reminder_schedule").update({ scheduled_for: retryTime, model_reason: `${schedule.model_reason}_spacing_retry` })
              .eq("user_id", device.user_id).eq("local_date", nowLocal.date).eq("goal_key", goal);
          }
          result.skipped++;
          continue;
        }

        const reminder = buildReminder(goal, progress);
        if (!reminder) { result.skipped++; continue; }

        // Reserve the daily send before calling Expo. The partial unique index prevents
        // overlapping cron invocations from sending duplicates. Delete reservation on failure.
        const { data: reservation, error: reserveError } = await supabase.from("goal_reminder_events").insert({
          user_id: device.user_id, local_date: nowLocal.date, goal_key: goal,
          event_type: "reserved", scheduled_for: schedule.scheduled_for, source: "edge_function",
        }).select("id").single();
        if (reserveError) { if (reserveError.code === "23505") result.skipped++; else { result.errors++; console.error("Reminder reservation failed", reserveError); } continue; }

        try {
          const pushResponse = await fetch("https://exp.host/--/api/v2/push/send", {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({
              to: device.expo_push_token, title: reminder.title, body: reminder.body,
              sound: "default", channelId: "goal-reminders",
              data: { type: "daily-goal-reminder", goal, date: nowLocal.date, scheduledFor: schedule.scheduled_for, model: "hybrid-v1" },
            }),
          });
          const payload = await pushResponse.json();
          const ticket = Array.isArray(payload?.data) ? payload.data[0] : payload?.data;
          if (!pushResponse.ok || ticket?.status !== "ok") throw new Error(ticket?.message ?? `Expo HTTP ${pushResponse.status}`);
          const { error: markSentError } = await supabase.from("goal_reminder_events")
            .update({ event_type: "sent", recorded_at: new Date().toISOString() })
            .eq("id", reservation.id);
          if (markSentError) throw markSentError;
          result.sent++;
        } catch (e) {
          await supabase.from("goal_reminder_events").delete().eq("id", reservation.id);
          result.errors++;
          console.error("Push send failed", device.user_id, goal, e);
        }
      }
    }
    return Response.json(result, { headers: corsHeaders });
  } catch (error) {
    console.error("Adaptive goal reminder function failed", error);
    return Response.json({ error: "Adaptive reminder processing failed" }, { status: 500, headers: corsHeaders });
  }
});
