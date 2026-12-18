import { supabase } from "../lib/supabase";

export type DailyHealthMetric = {
  metric_date: string;
  steps?: number | null;
  distance_km?: number | null;
  active_kcal?: number | null;
  water_ml?: number | null;
  sleep_minutes?: number | null;
  weight_kg?: number | null;
  calories_kcal?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  source?: "health_connect" | "healthkit" | "manual" | "mixed";
};

export type DailyHealthMetricRow = DailyHealthMetric & {
  user_id: string;
  id: string;
  synced_at: string;
  updated_at: string;
};

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function rollingSevenDates(today = new Date()): string[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return localDateKey(date);
  });
}

async function authenticatedUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Sign in to sync health history.");
  return data.user.id;
}

/** Upsert daily snapshots. Fields omitted by a source are preserved from the existing row. */
export async function upsertDailyHealthMetrics(
  metrics: DailyHealthMetric[],
): Promise<void> {
  if (metrics.length === 0) return;
  const userId = await authenticatedUserId();
  const dates = metrics.map((metric) => metric.metric_date);
  const { data: existing, error: readError } = await supabase
    .from("daily_health_metrics")
    .select("*")
    .eq("user_id", userId)
    .in("metric_date", dates);
  if (readError) throw readError;

  const existingByDate = new Map(
    ((existing ?? []) as DailyHealthMetricRow[]).map((row) => [row.metric_date, row]),
  );
  const now = new Date().toISOString();
  const rows = metrics.map((metric) => {
    const previous = existingByDate.get(metric.metric_date);
    // Omit undefined fields so a metric sync cannot erase another source's data.
    const definedFields = Object.fromEntries(
      Object.entries(metric).filter(([, value]) => value !== undefined),
    );
    return {
      ...previous,
      ...definedFields,
      user_id: userId,
      metric_date: metric.metric_date,
      source: metric.source ?? previous?.source ?? "mixed",
      synced_at: now,
    };
  });

  const { error } = await supabase
    .from("daily_health_metrics")
    .upsert(rows, { onConflict: "user_id,metric_date" });
  if (error) throw error;
}


export type DeviceHealthMetric = Omit<DailyHealthMetric, "source"> & {
  source: "health_connect" | "healthkit";
};

/**
 * Upsert intermediate device/app-computed summaries. Merge with the existing
 * staging row so a partial permission result cannot erase another metric.
 */
export async function upsertDeviceHealthMetrics(
  metrics: DeviceHealthMetric[],
): Promise<void> {
  if (metrics.length === 0) return;
  const userId = await authenticatedUserId();
  const dates = [...new Set(metrics.map((metric) => metric.metric_date))];
  const { data: existing, error: readError } = await supabase
    .from("device_health_metrics")
    .select("*")
    .eq("user_id", userId)
    .in("metric_date", dates);
  if (readError) throw readError;

  const existingByDate = new Map(
    ((existing ?? []) as Array<Record<string, unknown> & { metric_date: string }>).map(
      (row) => [row.metric_date, row],
    ),
  );
  const now = new Date().toISOString();
  const rows = metrics.map((metric) => {
    const previous = existingByDate.get(metric.metric_date);
    const definedFields = Object.fromEntries(
      Object.entries(metric).filter(([, value]) => value !== undefined),
    );
    return {
      ...previous,
      ...definedFields,
      user_id: userId,
      metric_date: metric.metric_date,
      source: metric.source ?? previous?.source,
      synced_at: now,
      updated_at: now,
    };
  });

  const { error } = await supabase
    .from("device_health_metrics")
    .upsert(rows, { onConflict: "user_id,metric_date" });
  if (error) throw error;
}

export async function getSevenDayHealthMetrics(
  today = new Date(),
): Promise<DailyHealthMetricRow[]> {
  const userId = await authenticatedUserId();
  const dates = rollingSevenDates(today);
  const { data, error } = await supabase
    .from("daily_health_metrics")
    .select("*")
    .eq("user_id", userId)
    .gte("metric_date", dates[0])
    .lte("metric_date", dates[6])
    .order("metric_date", { ascending: true });

  if (error) throw error;
  return (data ?? []) as DailyHealthMetricRow[];
}

export function metricMap<T extends keyof DailyHealthMetric>(
  rows: DailyHealthMetricRow[],
  field: T,
): Map<string, number> {
  const result = new Map<string, number>();
  for (const row of rows) {
    const value = row[field];
    if (typeof value === "number" && Number.isFinite(value)) {
      result.set(row.metric_date, value);
    }
  }
  return result;
}
