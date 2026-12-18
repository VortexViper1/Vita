import {
  aggregateRecord,
  getGrantedPermissions,
  initialize,
  readRecords,
  requestPermission,
} from "react-native-health-connect";

import { supabase } from "../lib/supabase";
import { upsertDeviceHealthMetrics } from "./dailyHealthMetrics";

import type {
  ActivityData,
  BodyData,
  DailyScore,
  HydrationData,
  NutritionData,
  SleepData,
} from "./types";

export interface HealthDataSource {
  getDailyScore?: () => Promise<DailyScore>;
  getActivity?: () => Promise<ActivityData>;
  getNutrition?: () => Promise<NutritionData>;
  getHydration?: () => Promise<HydrationData>;
  getSleep?: () => Promise<SleepData>;
  getBody?: () => Promise<BodyData>;
  syncDeviceMetricsToStaging?: () => Promise<void>;
}

const GOALS = { steps: 10000, waterMl: 2500, sleepMin: 480 } as const;

type HealthRecordType =
  | "Steps"
  | "Distance"
  | "ActiveCaloriesBurned"
  | "Hydration"
  | "SleepSession"
  | "Weight"
  | "ExerciseSession"
  | "Nutrition";

const READ_PERMISSIONS = [
  { accessType: "read" as const, recordType: "Steps" as const },
  { accessType: "read" as const, recordType: "Distance" as const },
  { accessType: "read" as const, recordType: "ActiveCaloriesBurned" as const },
  { accessType: "read" as const, recordType: "Hydration" as const },
  { accessType: "read" as const, recordType: "SleepSession" as const },
  { accessType: "read" as const, recordType: "Weight" as const },
  { accessType: "read" as const, recordType: "ExerciseSession" as const },
  { accessType: "read" as const, recordType: "Nutrition" as const },
];

let initialization: Promise<void> | null = null;

async function ensureHealthConnect(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      const ready = await initialize();

      if (!ready) {
        throw new Error(
          "Health Connect is unavailable. Install or enable Health Connect on this Android device.",
        );
      }
    })().catch((error) => {
      initialization = null;
      throw error;
    });
  }

  await initialization;
}

/**
 * Requests only the permission needed for the current data type.
 * A denied permission for one metric will not block unrelated metrics.
 */
async function ensurePermission(recordType: HealthRecordType): Promise<boolean> {
  await ensureHealthConnect();

  const required = READ_PERMISSIONS.find(
    (permission) => permission.recordType === recordType,
  );

  if (!required) return false;

  let granted = await getGrantedPermissions();
  const hasPermission = () =>
    granted.some(
      (permission) =>
        permission.accessType === "read" &&
        permission.recordType === recordType,
    );

  if (hasPermission()) return true;

  await requestPermission([required]);
  granted = await getGrantedPermissions();

  return hasPermission();
}

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function daysAgo(days: number): Date {
  const date = startOfToday();
  date.setDate(date.getDate() - days);
  return date;
}

function localDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

function localDayBounds(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function range(from: Date, to = new Date()) {
  return {
    operator: "between" as const,
    startTime: from.toISOString(),
    endTime: to.toISOString(),
  };
}

/**
 * Return null if this particular metric is unavailable or its permission
 * has not been granted. Other metrics can still load normally.
 */
async function aggregate(
  recordType: HealthRecordType,
  from: Date,
  to = new Date(),
): Promise<any | null> {
  try {
    const allowed = await ensurePermission(recordType);
    if (!allowed) return null;

    return await aggregateRecord({
      recordType: recordType as any,
      timeRangeFilter: range(from, to),
    } as any);
  } catch (error) {
    console.warn(`[Health Connect] Could not read ${recordType}:`, error);
    return null;
  }
}

async function safeReadRecords(
  recordType: HealthRecordType,
  from: Date,
  to = new Date(),
  pageSize = 100,
): Promise<any[]> {
  try {
    const allowed = await ensurePermission(recordType);
    if (!allowed) return [];

    const result = await readRecords(recordType as any, {
      timeRangeFilter: range(from, to),
      pageSize,
      ascending: false,
    } as any);

    return Array.isArray((result as any)?.records)
      ? (result as any).records
      : [];
  } catch (error) {
    console.warn(`[Health Connect] Could not read ${recordType}:`, error);
    return [];
  }
}

async function getActivity(): Promise<ActivityData> {
  const today = startOfToday();

  const [stepsResult, distanceResult, caloriesResult, exerciseRecords, body] =
    await Promise.all([
      aggregate("Steps", today),
      aggregate("Distance", today),
      aggregate("ActiveCaloriesBurned", today),
      safeReadRecords("ExerciseSession", today),
      getBody(),
    ]);

  const steps = num(stepsResult?.COUNT_TOTAL);

  const distanceMeters = num(
    distanceResult?.DISTANCE?.inMeters ??
      (distanceResult?.DISTANCE?.inKilometers != null
        ? num(distanceResult.DISTANCE.inKilometers) * 1000
        : 0),
  );
  const distanceKm = distanceMeters / 1000;

  const rawMeasuredKcal =
    caloriesResult?.ACTIVE_CALORIES_TOTAL?.inKilocalories ??
    (caloriesResult?.ACTIVE_CALORIES_TOTAL?.inCalories != null
      ? num(caloriesResult.ACTIVE_CALORIES_TOTAL.inCalories) / 1000
      : caloriesResult?.inKilocalories);

  const measuredKcal =
    rawMeasuredKcal == null ? undefined : num(rawMeasuredKcal);
  const hasMeasuredCalories =
    measuredKcal !== undefined && measuredKcal > 0;
  const estimatedKcal = estimateWalkingCalories(
    body.weightKg,
    distanceKm,
    steps,
  );
  const activeKcal = hasMeasuredCalories ? measuredKcal : estimatedKcal;

  const workouts = exerciseRecords.map((record: any) => ({
    id: String(
      record.metadata?.id ??
        `${record.startTime}-${record.exerciseType ?? "workout"}`,
    ),
    name: String(record.title ?? record.exerciseType ?? "Workout"),
    startedAt: record.startTime,
    durationMin: Math.max(
      0,
      (new Date(record.endTime).getTime() -
        new Date(record.startTime).getTime()) /
        60000,
    ),
    activeKcal: undefined,
  }));

  const week = await Promise.all(Array.from({ length: 7 }, async (_, index) => {
    const from = daysAgo(6 - index);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    const end = to > new Date() ? new Date() : to;
    const [stepDay, distanceDay, kcalDay] = await Promise.all([
      aggregate("Steps", from, end),
      aggregate("Distance", from, end),
      aggregate("ActiveCaloriesBurned", from, end),
    ]);
    const daySteps = num(stepDay?.COUNT_TOTAL);
    const meters = num(distanceDay?.DISTANCE?.inMeters ?? (distanceDay?.DISTANCE?.inKilometers != null ? num(distanceDay.DISTANCE.inKilometers) * 1000 : 0));
    const kcal = num(kcalDay?.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? (kcalDay?.ACTIVE_CALORIES_TOTAL?.inCalories != null ? num(kcalDay.ACTIVE_CALORIES_TOTAL.inCalories) / 1000 : 0));
    return { metric_date: localDate(from), steps: Math.round(daySteps), distance_km: meters / 1000, active_kcal: kcal };
  }));

  return {
    steps,
    stepGoal: GOALS.steps,
    week: week.map((row) => ({ date: row.metric_date, value: row.steps ?? 0 })),
    distanceKm,
    activeKcal,
    activeKcalSource: hasMeasuredCalories
      ? "measured"
      : estimatedKcal !== undefined
        ? "estimated"
        : "unavailable",
    workouts,
  };
}

async function getHydration(): Promise<HydrationData> {
  const today = startOfToday();
  const userId = await currentUserId();

  const [todayResult, weekResult, manualTodayResult, manualWeekResult] = await Promise.all([
    aggregate("Hydration", today),
    Promise.all(
      Array.from({ length: 7 }, async (_, index) => {
        const from = daysAgo(6 - index);
        const to = new Date(from);
        to.setDate(to.getDate() + 1);
        const result = await aggregate("Hydration", from, to);
        const liters = num(result?.VOLUME_TOTAL?.inLiters);
        const milliliters =
          num(result?.VOLUME_TOTAL?.inMilliliters) || liters * 1000;
        return { date: localDate(from), value: milliliters };
      }),
    ),
    userId
      ? supabase.from("hydration_logs").select("amount_ml, log_date")
          .eq("user_id", userId).eq("log_date", localDate(today))
      : Promise.resolve({ data: [], error: null } as any),
    userId
      ? supabase.from("hydration_logs").select("amount_ml, log_date")
          .eq("user_id", userId)
          .gte("log_date", localDate(daysAgo(6)))
          .lte("log_date", localDate(today))
      : Promise.resolve({ data: [], error: null } as any),
  ]);

  if (manualTodayResult.error) {
    console.warn("[Supabase] Could not load today's manual hydration:", manualTodayResult.error.message);
  }
  if (manualWeekResult.error) {
    console.warn("[Supabase] Could not load manual hydration history:", manualWeekResult.error.message);
  }

  const healthLiters = num(todayResult?.VOLUME_TOTAL?.inLiters);
  const healthMl =
    num(todayResult?.VOLUME_TOTAL?.inMilliliters) || healthLiters * 1000;
  const manualTodayMl = (manualTodayResult.data ?? []).reduce(
    (sum: number, row: any) => sum + num(row.amount_ml), 0,
  );
  const manualByDate = new Map<string, number>();
  for (const row of manualWeekResult.data ?? []) {
    const date = String(row.log_date);
    manualByDate.set(date, (manualByDate.get(date) ?? 0) + num(row.amount_ml));
  }

  const week = weekResult.map((entry) => ({
    ...entry,
    value: entry.value + (manualByDate.get(entry.date) ?? 0),
  }));


  // Manual logs are separate from Health Connect records, so add both sources.
  return {
    intakeMl: healthMl + manualTodayMl,
    targetMl: GOALS.waterMl,
    week,
  };
}

async function getSleep(): Promise<SleepData> {
  const now = new Date();
  const from = daysAgo(6);
  from.setHours(0, 0, 0, 0);

  // Health Connect and manual journal entries are independent sources.
  // Load them together so the dashboard and every useSleep() consumer agree.
  const [records, userId] = await Promise.all([
    safeReadRecords("SleepSession", from, now),
    currentUserId(),
  ]);

  type SleepCandidate = {
    start: number;
    end: number;
    durationMin: number;
    source: "health" | "manual";
  };

  const candidates: SleepCandidate[] = records
    .map((record: any) => {
      const start = new Date(record.startTime).getTime();
      const end = new Date(record.endTime).getTime();

      return {
        start,
        end,
        durationMin: Math.round((end - start) / 60000),
        source: "health" as const,
      };
    })
    .filter(
      (session) =>
        Number.isFinite(session.start) &&
        Number.isFinite(session.end) &&
        session.end > session.start &&
        session.end <= now.getTime() &&
        session.durationMin > 0,
    );

  if (userId) {
    try {
      const { data, error } = await supabase
        .from("manual_sleep_logs")
        .select("sleep_date, bedtime, wake_time, duration_min")
        .eq("user_id", userId)
        // Sleep is grouped by the date the session started, not its wake date.
        // This keeps overnight sessions visible when bedtime is yesterday
        // and wake-up is today.
        .gte("sleep_date", localDate(from))
        .lte("sleep_date", localDate(now))
        .order("sleep_date", { ascending: false })
        .limit(100);

      if (error) {
        console.warn(
          "[Supabase] Could not load manual sleep entries:",
          error.message,
        );
      } else {
        for (const row of data ?? []) {
          const start = new Date(row.bedtime).getTime();
          const end = new Date(row.wake_time).getTime();
          const durationMin = num(row.duration_min);

          if (
            Number.isFinite(start) &&
            Number.isFinite(end) &&
            end > start &&
            durationMin > 0
          ) {
            candidates.push({
              start,
              end,
              durationMin,
              source: "manual",
            });
          }
        }
      }
    } catch (error) {
      // A Supabase issue must not prevent synced Health Connect sleep
      // from remaining available.
      console.warn("[Supabase] Could not load manual sleep entries:", error);
    }
  }

  // Show the most recently completed sleep session. Do not add manual and
  // synced sessions together: they may describe the same night.
  const latest = candidates.sort((a, b) => b.end - a.end)[0];

  const durationMin = latest?.durationMin ?? 0;
  const sleepByDate = new Map<string, number>();
  for (const candidate of candidates) {
    const date = localDate(new Date(candidate.start));
    // Manual journal entry takes priority for a given sleep-start date.
    const existingManual = sleepByDate.get(`manual:${date}`);
    if (candidate.source === "manual") sleepByDate.set(`manual:${date}`, candidate.durationMin);
    else if (existingManual === undefined) sleepByDate.set(`health:${date}`, candidate.durationMin);
  }
  const sleepWeek = Array.from({ length: 7 }, (_, index) => {
    const date = localDate(daysAgo(6 - index));
    return { metric_date: date, sleep_minutes: sleepByDate.get(`manual:${date}`) ?? sleepByDate.get(`health:${date}`) };
  });

  return {
    durationMin,
    targetMin: GOALS.sleepMin,
    score:
      durationMin > 0
        ? Math.min(100, Math.round((durationMin / GOALS.sleepMin) * 100))
        : undefined,
    bedtime:
      latest === undefined ? undefined : new Date(latest.start).toISOString(),
    wakeTime:
      latest === undefined ? undefined : new Date(latest.end).toISOString(),
    // Stage breakdown is intentionally omitted until actual stage intervals
    // are mapped from the provider. Never fabricate Light/Deep/REM values.
  };
}

async function getBody(): Promise<BodyData> {
  const records = await safeReadRecords("Weight", daysAgo(365), new Date(), 1000);

  const healthHistory = records
    .map((record: any) => {
      const timestampValue = record.time ?? record.startTime;
      const timestamp = new Date(timestampValue).getTime();
      const weightKg = num(
        record.weight?.inKilograms ??
          (record.weight?.inGrams != null
            ? num(record.weight.inGrams) / 1000
            : record.weight?.inPounds != null
              ? num(record.weight.inPounds) * 0.45359237
              : 0),
      );
      return {
        ts: timestamp,
        date: Number.isFinite(timestamp) ? localDate(new Date(timestamp)) : "",
        value: weightKg,
        source: "health" as const,
      };
    })
    .filter((item: any) => item.value > 0 && Number.isFinite(item.ts) && item.date.length > 0);

  const userId = await currentUserId();
  let manualHistory: Array<{ ts: number; date: string; value: number; source: "manual" }> = [];
  if (userId) {
    const { data, error } = await supabase
      .from("body_measurements")
      .select("measured_on, weight_kg, source")
      .eq("user_id", userId)
      .eq("source", "manual")
      .gte("measured_on", localDate(daysAgo(365)))
      .order("measured_on", { ascending: false });

    if (error) {
      console.warn("[Supabase] Could not load manual weight entries:", error.message);
    } else {
      manualHistory = (data ?? []).map((row: any) => ({
        ts: new Date(`${row.measured_on}T12:00:00`).getTime(),
        date: String(row.measured_on),
        value: num(row.weight_kg),
        source: "manual" as const,
      })).filter((item) => item.value > 0 && Number.isFinite(item.ts));
    }
  }

  // One value per calendar date. A manually entered value wins for that date.
  const byDate = new Map<string, { ts: number; date: string; value: number; source: "manual" | "health" }>();
  for (const item of healthHistory) {
    const existing = byDate.get(item.date);
    if (!existing || existing.source !== "manual") byDate.set(item.date, item);
  }
  for (const item of manualHistory) byDate.set(item.date, item);

  const history = [...byDate.values()].sort((a, b) => b.ts - a.ts);
  const latest = history[0];
  const weekAgo = daysAgo(7).getTime();
  const recent = history.filter((item) => item.ts >= weekAgo);
  const weekChangeKg =
    recent.length >= 2 ? recent[0].value - recent[recent.length - 1].value : undefined;

  return {
    weightKg: latest?.value,
    weekChangeKg,
    history: history.map(({ date, value }) => ({ date, value })),
  };
}

async function getNutrition(): Promise<NutritionData> {
  const today = new Date();
  const { start, end } = localDayBounds(today);
  const [result, userId] = await Promise.all([
    aggregate("Nutrition", startOfToday()),
    currentUserId(),
  ]);

  const healthCalories = num(
    result?.ENERGY_TOTAL?.inKilocalories ??
      (result?.ENERGY_TOTAL?.inCalories != null
        ? num(result.ENERGY_TOTAL.inCalories) / 1000
        : 0),
  );
  const healthProtein = num(result?.PROTEIN_TOTAL?.inGrams);
  const healthCarbs = num(result?.TOTAL_CARBOHYDRATE_TOTAL?.inGrams);
  const healthFat = num(result?.TOTAL_FAT_TOTAL?.inGrams);

  let manual = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  if (userId) {
    const { data, error } = await supabase
      .from("food_logs")
      .select("calories_kcal, protein_g, carbs_g, fat_g")
      .eq("user_id", userId)
      .gte("consumed_at", start)
      .lt("consumed_at", end);

    if (error) {
      console.warn("[Supabase] Could not load manual nutrition logs:", error.message);
    } else {
      manual = (data ?? []).reduce((sum: typeof manual, row: any) => ({
        calories: sum.calories + num(row.calories_kcal),
        proteinG: sum.proteinG + num(row.protein_g),
        carbsG: sum.carbsG + num(row.carbs_g),
        fatG: sum.fatG + num(row.fat_g),
      }), manual);
    }
  }


  return {
    calories: healthCalories + manual.calories,
    proteinG: healthProtein + manual.proteinG,
    carbsG: healthCarbs + manual.carbsG,
    fatG: healthFat + manual.fatG,
    meals: [],
  };
}

async function getDailyScore(): Promise<DailyScore> {
  const [activity, hydration, sleep] = await Promise.all([
    getActivity(),
    getHydration(),
    getSleep(),
  ]);

  const goals = [
    activity.steps >= activity.stepGoal,
    hydration.intakeMl >= hydration.targetMl,
    sleep.durationMin >= (sleep.targetMin ?? GOALS.sleepMin),
  ];

  const goalsComplete = goals.filter(Boolean).length;

  return {
    value: Math.round((goalsComplete / goals.length) * 100),
    goalsComplete,
    goalsTotal: goals.length,
  };
}


/**
 * Collects the already-computed daily summaries and stages them in one batch.
 * Resource loaders above are read-only; only this coordinator writes staging data.
 */
async function syncDeviceMetricsToStaging(): Promise<void> {
  const [activity, hydration, sleep, body, nutrition] = await Promise.all([
    getActivity(),
    getHydration(),
    getSleep(),
    getBody(),
    getNutrition(),
  ]);

  const byDate = new Map<string, Record<string, unknown>>();
  const rowFor = (metricDate: string) => {
    const existing = byDate.get(metricDate) ?? { metric_date: metricDate };
    byDate.set(metricDate, existing);
    return existing;
  };
  const putPositive = (row: Record<string, unknown>, key: string, value: unknown) => {
    const parsed = Number(value);
    // A missing permission/provider result commonly appears as zero. Do not
    // replace a previously staged valid value with that ambiguous zero.
    if (Number.isFinite(parsed) && parsed > 0) row[key] = parsed;
  };

  for (const item of (activity as any).week ?? []) {
    putPositive(rowFor(String(item.date)), "steps", item.value);
  }
  const today = localDate(new Date());
  const todayActivity = rowFor(today);
  putPositive(todayActivity, "steps", (activity as any).steps);
  putPositive(todayActivity, "distance_km", (activity as any).distanceKm);
  putPositive(todayActivity, "active_kcal", (activity as any).activeKcal);

  for (const item of (hydration as any).week ?? []) {
    putPositive(rowFor(String(item.date)), "water_ml", item.value);
  }
  putPositive(rowFor(today), "water_ml", (hydration as any).intakeMl);

  for (const item of (body as any).history ?? []) {
    putPositive(rowFor(String(item.date)), "weight_kg", item.value);
  }

  const sleepDate = (sleep as any).bedtime
    ? localDate(new Date((sleep as any).bedtime))
    : today;
  const sleepMinutes = Number((sleep as any).durationMin);
  if (Number.isFinite(sleepMinutes) && sleepMinutes > 0) {
    rowFor(sleepDate).sleep_minutes = Math.round(sleepMinutes);
  }

  for (const item of (nutrition as any).week ?? []) {
    putPositive(rowFor(String(item.date)), "calories_kcal", item.value);
  }
  const todayNutrition = rowFor(today);
  putPositive(todayNutrition, "calories_kcal", (nutrition as any).calories);
  putPositive(todayNutrition, "protein_g", (nutrition as any).proteinG);
  putPositive(todayNutrition, "carbs_g", (nutrition as any).carbsG);
  putPositive(todayNutrition, "fat_g", (nutrition as any).fatG);

  const metrics = [...byDate.entries()]
    .filter(([, row]) => Object.keys(row).some((key) => key !== "metric_date"))
    .map(([, row]) => ({ ...row, source: "health_connect" as const }));

  await upsertDeviceHealthMetrics(metrics as any);

  // Once completed sleep is available, immediately patch that night's sleep
  // field in the final daily table without replacing its other metrics.
  if (sleepMinutes > 0) {
    const { error } = await supabase.rpc("apply_staged_sleep_metric", { d: sleepDate });
    if (error) throw error;
  }
}

export const healthDataSource: HealthDataSource = {
  getDailyScore,
  getActivity,
  getNutrition,
  getHydration,
  getSleep,
  getBody,
  syncDeviceMetricsToStaging,
};
function estimateWalkingCalories(
  weightKg: number | undefined,
  distanceKm: number,
  steps: number,
): number | undefined {
  if (!weightKg || weightKg <= 0 || steps <= 0) {
    return undefined;
  }

  // Use measured walking distance where available.
  // Otherwise approximate distance using a 0.75 m stride.
  const estimatedDistance =
    distanceKm > 0
      ? distanceKm
      : (steps * 0.75) / 1000;

  if (estimatedDistance <= 0) return undefined;

  return Math.round(0.5 * weightKg * estimatedDistance);
}