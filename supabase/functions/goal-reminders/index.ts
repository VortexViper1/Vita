  import { createClient } from "npm:@supabase/supabase-js@2";

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("GOAL_REMINDER_CRON_SECRET");

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  type GoalKey = "steps" | "hydration" | "sleep";

  type GoalReminder = {
    key: GoalKey;
    title: string;
    body: string;
  };

  type ReminderProgress = {
    steps_current: number;
    steps_target: number;
    hydration_ml_current: number;
    hydration_ml_target: number;
    sleep_minutes_current: number;
    sleep_minutes_target: number;
  };

  function localParts(timezone: string, now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);

    const value = (key: string) =>
      parts.find((part) => part.type === key)?.value ?? "";

    return {
      date: `${value("year")}-${value("month")}-${value("day")}`,
      hour: Number(value("hour")),
      minute: Number(value("minute")),
    };
  }

  function formatNumber(value: number): string {
    return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString("en-IN");
  }

  function buildReminders(progress: ReminderProgress): GoalReminder[] {
    const reminders: GoalReminder[] = [];

    const steps = Math.max(0, Number(progress.steps_current) || 0);
    const stepsTarget = Math.max(0, Number(progress.steps_target) || 0);
    if (stepsTarget > 0 && steps < stepsTarget) {
      reminders.push({
        key: "steps",
        title: "Mama, steps ekkada? 😂",
        body: `Ivvala ${formatNumber(steps)} / ${formatNumber(stepsTarget)} steps ae ayyayi ra! Inka ${formatNumber(stepsTarget - steps)} steps veyyi mama. Let's go! 👟`,
      });
    }

    const water = Math.max(0, Number(progress.hydration_ml_current) || 0);
    const waterTarget = Math.max(0, Number(progress.hydration_ml_target) || 0);
    if (waterTarget > 0 && water < waterTarget) {
      reminders.push({
        key: "hydration",
        title: "Mama, water taagava? 💧😂",
        body: `Ivvala ${formatNumber(water)} ml ae taagavu ra. Inka ${formatNumber(waterTarget - water)} ml goal migilindi mama. Water break teesko! 💦`,
      });
    }

    const sleep = Math.max(0, Number(progress.sleep_minutes_current) || 0);
    const sleepTarget = Math.max(0, Number(progress.sleep_minutes_target) || 0);
    if (sleepTarget > 0 && sleep < sleepTarget) {
      reminders.push({
        key: "sleep",
        title: "Mama, rest kuda important ra! 🌙",
        body: "Nee sleep goal inka complete kaaledu. Avakasam unte konchem early ga paduko mama. 😴",
      });
    }

    return reminders;
  }

  Deno.serve(async (request) => {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers: corsHeaders },
      );
    }
    if (
    !cronSecret ||
    request.headers.get("x-cron-secret") !== cronSecret
  ) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: corsHeaders },
    );
  }

    if (!supabaseUrl || !serviceRoleKey) {
      return Response.json(
        { error: "Server environment is not configured" },
        { status: 500, headers: corsHeaders },
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    try {
      const { data: devices, error: deviceError } = await supabase
        .from("goal_reminder_devices")
        .select("user_id, expo_push_token, timezone");

      if (deviceError) throw deviceError;

      const results = { checked: 0, sent: 0, skipped: 0, errors: 0 };

      for (const device of devices ?? []) {
        results.checked++;

        if (!device.expo_push_token) {
          results.skipped++;
          continue;
        }

        const timezone = device.timezone || "Asia/Kolkata";
        let local: ReturnType<typeof localParts>;
        try {
          local = localParts(timezone);
        } catch (error) {
          results.errors++;
          console.error("Invalid timezone for user", device.user_id, error);
          continue;
        }

        // Cron runs every minute. The five-minute window tolerates small delays.
        const slot =
          local.hour === 14 && local.minute <= 4
            ? "14:00"
            : local.hour === 19 && local.minute <= 4
              ? "19:00"
              : null;

        if (!slot) {
          results.skipped++;
          continue;
        }

        const { data: progress, error: progressError } = await supabase
          .from("goal_reminder_progress")
          .select("steps_current, steps_target, hydration_ml_current, hydration_ml_target, sleep_minutes_current, sleep_minutes_target")
          .eq("user_id", device.user_id)
          .eq("local_date", local.date)
          .maybeSingle();

        if (progressError) {
          results.errors++;
          console.error("Progress lookup failed", device.user_id, progressError);
          continue;
        }

        // Never send reminders based on yesterday's data.
        if (!progress) {
          results.skipped++;
          continue;
        }

        const reminders = buildReminders(progress as ReminderProgress);

        for (const reminder of reminders) {
          // The unique user/date/slot/goal constraint prevents duplicate sends.
          const { data: history, error: historyError } = await supabase
            .from("goal_reminder_history")
            .insert({
              user_id: device.user_id,
              local_date: local.date,
              slot,
              goal_key: reminder.key,
            })
            .select("id")
            .single();

          if (historyError) {
            if (historyError.code === "23505") {
              results.skipped++;
              continue;
            }
            results.errors++;
            console.error("Could not reserve reminder", device.user_id, historyError);
            continue;
          }

          try {
            const pushResponse = await fetch("https://exp.host/--/api/v2/push/send", {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                to: device.expo_push_token,
                title: reminder.title,
                body: reminder.body,
                sound: "default",
                channelId: "goal-reminders",
                data: {
                  type: "daily-goal-reminder",
                  goal: reminder.key,
                  date: local.date,
                  slot,
                },
              }),
            });

            const responseBody = await pushResponse.json();
            const ticket = Array.isArray(responseBody?.data)
              ? responseBody.data[0]
              : responseBody?.data;

            if (!pushResponse.ok || ticket?.status !== "ok") {
              throw new Error(
                ticket?.message ?? ticket?.details?.error ?? `Expo HTTP ${pushResponse.status}`,
              );
            }

            results.sent++;
          } catch (error) {
            // Allow the next scheduled run to retry after a send failure.
            await supabase
              .from("goal_reminder_history")
              .delete()
              .eq("id", history.id);
            results.errors++;
            console.error("Push send failed", device.user_id, error);
          }
        }
      }

      return Response.json(results, { headers: corsHeaders });
    } catch (error) {
      console.error("Goal reminder function failed", error);
      return Response.json(
        { error: "Goal reminder processing failed" },
        { status: 500, headers: corsHeaders },
      );
    }
  });
