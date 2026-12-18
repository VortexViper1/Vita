import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import Card from "../../src/components/ui/Card";
import { Section } from "../../src/components/ui/Section";

import {
  formatDuration,
  formatNumber,
  formatVolume,
} from "../../src/data/format";
import {
  useActivity,
  useBody,
  useHydration,
  useSleep,
} from "../../src/data/hooks";
import { refreshProps } from "../../src/data/resource";
import type {
  ActivityData,
  BodyData,
  HydrationData,
  SleepData,
} from "../../src/data/types";
import { supabase } from "../../src/lib/supabase";
import { useTheme } from "../../src/theme/ThemeProvider";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

type WeekPoint = { date: string; value: number };
type ManualSleepRow = {
  sleep_date: string;
  duration_min: number;
  created_at?: string;
};
type ManualNutritionPoint = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

function refreshIfAvailable(resource: unknown) {
  if (resource && typeof resource === "object" && "refresh" in resource) {
    const refresh = (resource as { refresh?: unknown }).refresh;
    if (typeof refresh === "function") void refresh.call(resource);
  }
}

// All cloud history is keyed to the agreed Asia/Kolkata calendar.
function istDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function addDays(dateKey: string, amount: number) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function mondayOf(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  const day = date.getUTCDay();
  return addDays(dateKey, -(day === 0 ? 6 : day - 1));
}

function useBrand() {
  const { colors, resolvedMode } = useTheme();
  const dark = resolvedMode === "dark";
  return {
    dark,
    panel: dark ? "#172923" : "#FFFEFA",
    ink: dark ? "#F4F1E8" : "#10241D",
    soft: dark ? "#A9B5AE" : "#607067",
    line: dark ? "rgba(247,244,236,0.14)" : "rgba(24,61,50,0.14)",
    accent: dark ? "#B7E6CB" : "#183D32",
    gold: colors.amber ?? "#D6B47A",
    blue: colors.blue ?? "#6878C8",
    green: colors.ringMove ?? "#4D9874",
    water: colors.ringStand ?? "#65A9B7",
    exercise: colors.ringExercise ?? "#D69A56",
  };
}

function ChartReveal({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(delay)
              .duration(520)
              .springify()
              .damping(20)
      }
    >
      {children}
    </Animated.View>
  );
}

export default function ProgressScreen() {
  const activity = useActivity();
  const hydration = useHydration();
  const sleep = useSleep();
  const body = useBody();
  const [manualSleepWeek, setManualSleepWeek] = useState<WeekPoint[]>([]);
  const [manualHydrationWeek, setManualHydrationWeek] = useState<WeekPoint[]>([]);
  const [manualWeightWeek, setManualWeightWeek] = useState<WeekPoint[]>([]);
  const [manualNutritionWeek, setManualNutritionWeek] = useState<ManualNutritionPoint[]>([]);
  const [cloudWeek, setCloudWeek] = useState<Array<{ metric_date: string; steps: number | null; water_ml: number | null; sleep_minutes: number | null; weight_kg: number | null; calories_kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; synced_at: string | null }>>([]);

  const resourcesRef = useRef({ activity, hydration, sleep, body });
  resourcesRef.current = { activity, hydration, sleep, body };
  const hasFocusedOnce = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (hasFocusedOnce.current) {
        const current = resourcesRef.current;
        refreshIfAvailable(current.activity);
        refreshIfAvailable(current.hydration);
        refreshIfAvailable(current.sleep);
        refreshIfAvailable(current.body);
      } else {
        hasFocusedOnce.current = true;
      }

      let active = true;
      let refreshTimeout: ReturnType<typeof setTimeout> | undefined;

      // Archived days are read from weekly_summaries. The live week continues
      // to read daily snapshots and raw logs until the next IST archive run.
      const loadProgressHistory = async () => {
        try {
          const { data: authData, error: authError } = await supabase.auth.getUser();
          if (authError) throw authError;
          if (!authData.user) {
            if (active) {
              setCloudWeek([]);
              setManualSleepWeek([]);
              setManualHydrationWeek([]);
              setManualWeightWeek([]);
              setManualNutritionWeek([]);
            }
            return;
          }

          const todayDate = istDate(new Date());
          const fromDate = addDays(todayDate, -6);
          const currentWeekStart = mondayOf(todayDate);
          const previousWeekStart = addDays(currentWeekStart, -7);
          const userId = authData.user.id;

          const [summaryResult, archiveResult, hydrationResult, sleepResult, bodyResult, foodResult] = await Promise.all([
            supabase
              .from("daily_health_metrics")
              .select("metric_date, steps, water_ml, sleep_minutes, weight_kg, calories_kcal, protein_g, carbs_g, fat_g, synced_at")
              .eq("user_id", userId)
              .gte("metric_date", fromDate)
              .lte("metric_date", todayDate)
              .order("metric_date", { ascending: true }),
            supabase
              .from("weekly_summaries")
              .select("week_start, daily_breakdown")
              .eq("user_id", userId)
              .gte("week_start", previousWeekStart)
              .lte("week_start", currentWeekStart),
            supabase
              .from("hydration_logs")
              .select("amount_ml, log_date")
              .eq("user_id", userId)
              .gte("log_date", fromDate)
              .lte("log_date", todayDate),
            supabase
              .from("manual_sleep_logs")
              .select("sleep_date, duration_min, created_at")
              .eq("user_id", userId)
              .gte("sleep_date", fromDate)
              .lte("sleep_date", todayDate)
              .order("sleep_date", { ascending: true })
              .order("created_at", { ascending: true }),
            supabase
              .from("body_measurements")
              .select("measured_on, weight_kg, source")
              .eq("user_id", userId)
              .eq("source", "manual")
              .gte("measured_on", fromDate)
              .lte("measured_on", todayDate)
              .order("measured_on", { ascending: true }),
            supabase
              .from("food_logs")
              .select("consumed_at, calories_kcal, protein_g, carbs_g, fat_g")
              .eq("user_id", userId)
              .gte("consumed_at", `${fromDate}T00:00:00+05:30`)
              .lte("consumed_at", `${todayDate}T23:59:59.999+05:30`),
          ]);

          for (const result of [summaryResult, hydrationResult, sleepResult, bodyResult, foodResult]) {
            if (result.error) throw result.error;
          }

          // The weekly table is introduced by the archive migration. If it has
          // not been installed yet, keep the live Progress screen working.
          if (archiveResult.error) {
            console.warn("[Supabase] Weekly archive is not available yet:", archiveResult.error.message);
          }

          type CloudRow = {
            metric_date: string;
            steps: number | null;
            water_ml: number | null;
            sleep_minutes: number | null;
            weight_kg: number | null;
            calories_kcal: number | null;
            protein_g: number | null;
            carbs_g: number | null;
            fat_g: number | null;
            synced_at: string | null;
          };

          const cloudByDate = new Map<string, CloudRow>();
          const archivedHydration = new Map<string, number>();
          const archivedSleep = new Map<string, number>();
          const archivedNutrition = new Map<string, ManualNutritionPoint>();

          for (const archive of archiveResult.data ?? []) {
            const breakdown = Array.isArray(archive.daily_breakdown) ? archive.daily_breakdown : [];
            for (const day of breakdown as Array<Record<string, unknown>>) {
              const date = String(day.date ?? "");
              if (!date || date < fromDate || date > todayDate) continue;
              cloudByDate.set(date, {
                metric_date: date,
                steps: day.steps == null ? null : Number(day.steps),
                water_ml: day.water_ml == null ? null : Number(day.water_ml),
                sleep_minutes: day.sleep_minutes == null ? null : Number(day.sleep_minutes),
                weight_kg: null,
                calories_kcal: day.calories_kcal == null ? null : Number(day.calories_kcal),
                protein_g: day.protein_g == null ? null : Number(day.protein_g),
                carbs_g: day.carbs_g == null ? null : Number(day.carbs_g),
                fat_g: day.fat_g == null ? null : Number(day.fat_g),
                synced_at: null,
              });
              if (day.water_ml != null) archivedHydration.set(date, Number(day.water_ml));
              if (day.sleep_minutes != null) archivedSleep.set(date, Number(day.sleep_minutes));
              if (
                day.calories_kcal != null || day.protein_g != null ||
                day.carbs_g != null || day.fat_g != null
              ) {
                archivedNutrition.set(date, {
                  date,
                  calories: Number(day.calories_kcal) || 0,
                  protein: Number(day.protein_g) || 0,
                  carbs: Number(day.carbs_g) || 0,
                  fat: Number(day.fat_g) || 0,
                });
              }
            }
          }

          // Live rows take precedence over archived values for overlapping dates.
          for (const row of summaryResult.data ?? []) {
            cloudByDate.set(String(row.metric_date), {
              metric_date: String(row.metric_date),
              steps: row.steps == null ? null : Number(row.steps),
              water_ml: row.water_ml == null ? null : Number(row.water_ml),
              sleep_minutes: row.sleep_minutes == null ? null : Number(row.sleep_minutes),
              weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
              calories_kcal: row.calories_kcal == null ? null : Number(row.calories_kcal),
              protein_g: row.protein_g == null ? null : Number(row.protein_g),
              carbs_g: row.carbs_g == null ? null : Number(row.carbs_g),
              fat_g: row.fat_g == null ? null : Number(row.fat_g),
              synced_at: row.synced_at ?? null,
            });
          }

          const hydrationByDate = new Map<string, number>(archivedHydration);
          for (const row of hydrationResult.data ?? []) {
            const date = String(row.log_date);
            hydrationByDate.set(date, (hydrationByDate.get(date) ?? 0) + (Number(row.amount_ml) || 0));
          }

          const sleepByDate = new Map<string, number>(archivedSleep);
          for (const row of (sleepResult.data ?? []) as ManualSleepRow[]) {
            sleepByDate.set(String(row.sleep_date), Number(row.duration_min) || 0);
          }

          const weightByDate = new Map<string, number>();
          for (const row of bodyResult.data ?? []) {
            const weight = Number(row.weight_kg);
            if (Number.isFinite(weight) && weight > 0) weightByDate.set(String(row.measured_on), weight);
          }

          const nutritionByDate = new Map<string, ManualNutritionPoint>(archivedNutrition);
          for (const row of foodResult.data ?? []) {
            const date = istDate(new Date(row.consumed_at));
            const point = nutritionByDate.get(date) ?? { date, calories: 0, protein: 0, carbs: 0, fat: 0 };
            point.calories += Number(row.calories_kcal) || 0;
            point.protein += Number(row.protein_g) || 0;
            point.carbs += Number(row.carbs_g) || 0;
            point.fat += Number(row.fat_g) || 0;
            nutritionByDate.set(date, point);
          }

          if (active) {
            setCloudWeek([...cloudByDate.values()].sort((a, b) => a.metric_date.localeCompare(b.metric_date)));
            setManualHydrationWeek([...hydrationByDate.entries()].map(([date, value]) => ({ date, value })));
            setManualSleepWeek([...sleepByDate.entries()].map(([date, value]) => ({ date, value })).filter((point) => point.value > 0));
            setManualWeightWeek([...weightByDate.entries()].map(([date, value]) => ({ date, value })));
            setManualNutritionWeek([...nutritionByDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
          }
        } catch (error) {
          console.warn("[Supabase] Unable to load Progress history:", error);
        }
      };

      // Run once when Progress opens, then refresh at 11:55 PM local time.
      // React Native timers run only while the app process is active; if the
      // app is suspended, the next focus/open also performs an immediate read.
      const scheduleNextCloudRefresh = () => {
        if (!active) return;
        const now = new Date();
        const nextRefresh = new Date(now);
        nextRefresh.setHours(23, 55, 0, 0);
        if (nextRefresh.getTime() <= now.getTime()) {
          nextRefresh.setDate(nextRefresh.getDate() + 1);
        }

        refreshTimeout = setTimeout(async () => {
          await loadProgressHistory();
          scheduleNextCloudRefresh();
        }, Math.max(0, nextRefresh.getTime() - now.getTime()));
      };

      void loadProgressHistory();
      scheduleNextCloudRefresh();
      return () => {
        active = false;
        if (refreshTimeout) clearTimeout(refreshTimeout);
      };
    }, []),
  );

  return (
    <TabScreen title="Progress" subtitle="YOUR HEALTH, IN PERSPECTIVE" {...refreshProps(activity)}>
      <ProgressContent
        activity={((activity as any)?.status === "ready" ? (activity as any).data : {
          steps: 0, stepGoal: 10000, distanceKm: 0, activeKcal: undefined, workouts: [], week: [],
        }) as ActivityData}
        hydration={((hydration as any)?.status === "ready" ? (hydration as any).data : {
          intakeMl: 0, targetMl: 2500, week: [],
        }) as HydrationData}
        sleep={((sleep as any)?.status === "ready" ? (sleep as any).data : {
          durationMin: 0, targetMin: 480,
        }) as SleepData}
        body={((body as any)?.status === "ready" ? (body as any).data : {
          weightKg: undefined, history: [],
        }) as BodyData}
        manualSleepWeek={manualSleepWeek}
        manualHydrationWeek={manualHydrationWeek}
        manualWeightWeek={manualWeightWeek}
        manualNutritionWeek={manualNutritionWeek}
        cloudWeek={cloudWeek}
      />
    </TabScreen>
  );
}

function ProgressContent({
  activity,
  hydration,
  sleep,
  body,
  manualSleepWeek,
  cloudWeek,
  manualHydrationWeek,
  manualWeightWeek,
  manualNutritionWeek,
}: {
  activity: ActivityData;
  hydration: HydrationData;
  sleep: SleepData;
  body: BodyData;
  manualSleepWeek: WeekPoint[];
  manualHydrationWeek: WeekPoint[];
  manualWeightWeek: WeekPoint[];
  manualNutritionWeek: ManualNutritionPoint[];
  cloudWeek: Array<{ metric_date: string; steps: number | null; water_ml: number | null; sleep_minutes: number | null; weight_kg: number | null; calories_kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; synced_at: string | null }>;
}) {
  const brand = useBrand();
  const reduceMotion = Boolean(useReducedMotion());
  const contentOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const contentOffset = useSharedValue(reduceMotion ? 0 : 18);

  React.useEffect(() => {
    contentOpacity.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
    contentOffset.value = withTiming(0, { duration: 680, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [contentOffset, contentOpacity]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentOffset.value }],
  }));

  const activityWeek =
    (activity as ActivityData & { week?: WeekPoint[] }).week ?? [];
  const connectedSleepWeek =
    (sleep as SleepData & { week?: WeekPoint[] }).week ?? [];
  const hydrationWeek = hydration.week ?? [];
  const stepGoal = activity.stepGoal || 10000;
  const waterGoal = hydration.targetMl || 2500;
  const sleepGoal = sleep.targetMin || 480;

  // Always render the same rolling seven calendar days. Missing readings stay
  // null (a gap), never a fabricated zero or interpolated value.
  const todayDate = istDate(new Date());
  const dates = Array.from({ length: 7 }, (_, index) => addDays(todayDate, index - 6));

  const toMap = (items: WeekPoint[]) =>
    new Map(items.map((item) => [item.date, Number(item.value) || 0]));

  const cloudSteps = new Map(cloudWeek.filter((row) => row.steps !== null).map((row) => [row.metric_date, Number(row.steps)]));
  const cloudWater = new Map(cloudWeek.filter((row) => row.water_ml !== null).map((row) => [row.metric_date, Number(row.water_ml)]));
  const cloudSleep = new Map(cloudWeek.filter((row) => row.sleep_minutes !== null).map((row) => [row.metric_date, Number(row.sleep_minutes)]));
  const stepMap = new Map(toMap(activityWeek));
  for (const [date, value] of cloudSteps) stepMap.set(date, value);
  const waterMap = new Map(toMap(hydrationWeek));
  for (const [date, value] of cloudWater) waterMap.set(date, value);
  for (const [date, value] of toMap(manualHydrationWeek)) {
    if (!waterMap.has(date)) waterMap.set(date, value);
  }
  const connectedSleepMap = new Map(toMap(connectedSleepWeek));
  for (const [date, value] of cloudSleep) connectedSleepMap.set(date, value);
  const manualSleepMap = toMap(manualSleepWeek);

  const steps = dates.map((date) => ({
    date,
    value: stepMap.has(date) ? stepMap.get(date)! : null,
  }));
  const water = dates.map((date) => ({
    date,
    value: waterMap.has(date) ? waterMap.get(date)! : null,
  }));
  const sleepData = dates.map((date) => ({
    date,
    // A manual journal entry takes precedence for that night; otherwise use
    // the connected-device aggregate if the platform source provides it.
    value: manualSleepMap.has(date)
      ? manualSleepMap.get(date)!
      : connectedSleepMap.has(date)
        ? connectedSleepMap.get(date)!
        : null,
  }));

  const knownAverage = (values: Array<{ value: number | null }>) => {
    const valid = values.filter((point): point is { value: number } => point.value !== null);
    return valid.length
      ? Math.round(valid.reduce((sum, point) => sum + point.value, 0) / valid.length)
      : undefined;
  };

  const stepAverage = knownAverage(steps);
  const waterAverage = knownAverage(water);
  const sleepAverage = knownAverage(sleepData);
  const cloudWeights = cloudWeek.filter((row) => row.weight_kg !== null).sort((a, b) => b.metric_date.localeCompare(a.metric_date));
  const latestCloudWeight = cloudWeights[0]?.weight_kg;
  const latestManualWeight = [...manualWeightWeek].sort((a, b) => b.date.localeCompare(a.date))[0]?.value;
  const nutritionFromCloud = cloudWeek.some((row) => row.calories_kcal !== null || row.protein_g !== null || row.carbs_g !== null || row.fat_g !== null);
  const nutritionPoints = dates.map((date) => {
    const cloud = cloudWeek.find((row) => row.metric_date === date);
    const manual = manualNutritionWeek.find((row) => row.date === date);
    return {
      date,
      calories: cloud?.calories_kcal ?? manual?.calories ?? null,
      protein: cloud?.protein_g ?? manual?.protein ?? null,
      carbs: cloud?.carbs_g ?? manual?.carbs ?? null,
      fat: cloud?.fat_g ?? manual?.fat ?? null,
    };
  });
  const latestSyncAt = cloudWeek
    .map((row) => row.synced_at)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
  const lastSyncLabel = latestSyncAt
    ? new Date(latestSyncAt).toLocaleString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "No cloud sync recorded yet";

  return (
    <Animated.View style={[styles.progressContent, contentStyle]}>
      <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(620)}>
      <View style={[styles.intro, { borderBottomColor: brand.line }]}>
        <Animated.Text
          entering={reduceMotion ? undefined : FadeInDown.delay(80).duration(500)}
          style={[styles.eyebrow, { color: brand.soft }]}
        >
          Anthrop ANALYTICS
        </Animated.Text>
        <Animated.Text
          entering={
            reduceMotion
              ? undefined
              : FadeInDown.delay(170).duration(700).springify().damping(18)
          }
          style={[styles.headline, { color: brand.ink }]}
        >
          Your health,{"\n"}day by day.
        </Animated.Text>
        <Animated.Text
          entering={reduceMotion ? undefined : FadeIn.delay(340).duration(650)}
          style={[styles.introCopy, { color: brand.soft }]}
        >
Your seven day health history, saved as daily summaries.
        </Animated.Text>
      </View>
      </Animated.View>

      <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(130).duration(500)}>
      <View style={styles.periodRow}>
        <Text style={[styles.periodTitle, { color: brand.ink }]}>LAST 7 DAYS</Text>
        <Text style={[styles.periodMeta, { color: brand.soft }]}>ROLLING WEEK</Text>
      </View>
      </Animated.View>

      <ChartReveal delay={180}>
      <Section title="Steps" description="Daily movement · target shown as the goal line.">
        <Card>
          <ChartHeading
            value={stepAverage === undefined ? "—" : formatNumber(stepAverage)}
            unit="average steps / recorded day"
            color={brand.ink}
            muted={brand.soft}
          />
          <DailyBarGraph
            points={steps}
            goal={stepGoal}
            color={brand.green}
            ink={brand.ink}
            muted={brand.soft}
            line={brand.line}
            formatValue={(value) => formatNumber(value)}
          />
          {activityWeek.length === 0 ? (
            <Text style={[styles.note, { color: brand.soft }]}>
              Weekly step history is not being returned by this device source yet. The seven-day axis is ready; connect the daily step history to populate it.
            </Text>
          ) : null}
        </Card>
      </Section>
      </ChartReveal>

      <ChartReveal delay={250}>
      <Section title="Hydration" description="Daily water intake · flowing trend against your target.">
        <Card>
          <ChartHeading
            value={waterAverage === undefined ? "—" : `${formatVolume(waterAverage).value} ${formatVolume(waterAverage).unit}`}
            unit="average intake / recorded day"
            color={brand.ink}
            muted={brand.soft}
          />
          <DailyLineGraph
            points={water}
            goal={waterGoal}
            color={brand.water}
            ink={brand.ink}
            muted={brand.soft}
            line={brand.line}
            formatValue={(value) => {
              const formatted = formatVolume(value);
              return `${formatted.value} ${formatted.unit}`;
            }}
          />
        </Card>
      </Section>
      </ChartReveal>

      <ChartReveal delay={320}>
      <Section title="Sleep" description="Nightly recovery · duration compared with your sleep target.">
        <Card>
          <ChartHeading
            value={sleepAverage === undefined ? "—" : formatDuration(sleepAverage)}
            unit="average sleep / recorded night"
            color={brand.ink}
            muted={brand.soft}
          />
          <DailySleepGraph
            points={sleepData}
            goal={sleepGoal}
            color={brand.blue}
            ink={brand.ink}
            muted={brand.soft}
            line={brand.line}
          />
        </Card>
      </Section>
      </ChartReveal>

      <ChartReveal delay={390}>
      <Section title="Body trend" description="Your latest recorded weight and weekly direction.">
        <Card>
          <View style={styles.bodyRow}>
            <View style={styles.bodyCopy}>
              <Text style={[styles.bodyLabel, { color: brand.soft }]}>LATEST WEIGHT</Text>
              <Animated.Text
                entering={
                  reduceMotion
                    ? undefined
                    : FadeInDown.delay(520).duration(560).springify().damping(18)
                }
                style={[styles.bodyValue, { color: brand.ink }]}
              >
                {(latestManualWeight ?? latestCloudWeight ?? body.weightKg) !== undefined ? `${formatNumber(latestManualWeight ?? latestCloudWeight ?? body.weightKg!, 1)} kg` : "—"}
              </Animated.Text>
              <Animated.Text
                entering={reduceMotion ? undefined : FadeIn.delay(660).duration(520)}
                style={[styles.bodyHint, { color: brand.soft }]}
              >
                {body.weekChangeKg !== undefined
                  ? `${body.weekChangeKg > 0 ? "+" : ""}${formatNumber(body.weekChangeKg, 1)} kg over the last week`
                  : "Add measurements to build your body trend"}
              </Animated.Text>
            </View>
            <BodyBadge
              backgroundColor={brand.dark ? "#263B31" : "#EDF2E9"}
              color={brand.accent}
            />
          </View>
        </Card>
      </Section>
      </ChartReveal>

      <ChartReveal delay={460}>
      <Section title="Nutrition" description="Meals you logged · daily calories and macros from your saved records.">
        <Card>
          <View style={styles.nutritionGrid}>
            {([
              ["CALORIES", "kcal", "calories"],
              ["PROTEIN", "g", "protein"],
              ["CARBS", "g", "carbs"],
              ["FAT", "g", "fat"],
            ] as const).map(([label, unit, key], index) => {
              const recorded = nutritionPoints.filter((point) => point[key] !== null);
              const average = recorded.length
                ? recorded.reduce((sum, point) => sum + (point[key] ?? 0), 0) / recorded.length
                : null;
              return (
                <Animated.View
                  key={key}
                  entering={
                    reduceMotion
                      ? undefined
                      : FadeInDown.delay(560 + index * 80).duration(480).springify().damping(18)
                  }
                  style={styles.nutritionMetric}
                >
                  <Text style={[styles.nutritionLabel, { color: brand.soft }]}>{label}</Text>
                  <Text style={[styles.nutritionValue, { color: brand.ink }]}>
                    {average === null ? "—" : `${formatNumber(Math.round(average))} ${unit}`}
                  </Text>
                  <Text style={[styles.nutritionHint, { color: brand.soft }]}>daily average</Text>
                </Animated.View>
              );
            })}
          </View>
          {manualNutritionWeek.length === 0 && !nutritionFromCloud ? (
            <Text style={[styles.note, { color: brand.soft }]}>Your saved meal logs will appear here.</Text>
          ) : null}
        </Card>
      </Section>
      </ChartReveal>
    </Animated.View>
  );
}

// Gently "breathing" badge. The outer view handles the entrance, the inner
// view handles the loop, so the two transforms never fight each other.
function BodyBadge({
  backgroundColor,
  color,
}: {
  backgroundColor: string;
  color: string;
}) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  React.useEffect(() => {
    if (reduceMotion) return;
    scale.value = withDelay(
      1200,
      withRepeat(
        withSequence(
          withTiming(1.07, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
  }, [reduceMotion, scale]);

  const breatheStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={
        reduceMotion ? undefined : ZoomIn.delay(560).duration(520).springify().damping(13)
      }
      style={styles.bodyBadgeWrap}
    >
      <Animated.View style={[styles.bodyBadge, { backgroundColor }, breatheStyle]}>
        <Text style={[styles.bodyBadgeText, { color }]}>BODY</Text>
      </Animated.View>
    </Animated.View>
  );
}

function ChartHeading({
  value,
  unit,
  color,
  muted,
}: {
  value: string;
  unit: string;
  color: string;
  muted: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.chartHeading}>
      <Animated.Text
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(260).duration(520).springify().damping(18)
        }
        style={[styles.chartNumber, { color }]}
      >
        {value}
      </Animated.Text>
      <Animated.Text
        entering={reduceMotion ? undefined : FadeIn.delay(380).duration(520)}
        style={[styles.chartUnit, { color: muted }]}
      >
        {unit}
      </Animated.Text>
    </View>
  );
}

// Bar that grows from the baseline, and re-animates whenever its value changes
// (for example when cloud history arrives after the first render).
function AnimatedBarFill({
  height,
  color,
  delay,
}: {
  height: number;
  color: string;
  delay: number;
}) {
  const reduceMotion = useReducedMotion();
  const animatedHeight = useSharedValue(reduceMotion ? height : 0);

  React.useEffect(() => {
    animatedHeight.value = reduceMotion
      ? height
      : withDelay(
          delay,
          withTiming(height, { duration: 760, easing: Easing.out(Easing.cubic) }),
        );
  }, [animatedHeight, delay, height, reduceMotion]);

  const style = useAnimatedStyle(() => ({ height: animatedHeight.value }));

  return <Animated.View style={[styles.barFill, { backgroundColor: color }, style]} />;
}

// Sleep bar that fills from the left towards the target.
function AnimatedSleepFill({
  ratio,
  color,
  delay,
}: {
  ratio: number;
  color: string;
  delay: number;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? ratio : 0);

  React.useEffect(() => {
    progress.value = reduceMotion
      ? ratio
      : withDelay(
          delay,
          withTiming(ratio, { duration: 820, easing: Easing.out(Easing.cubic) }),
        );
  }, [delay, progress, ratio, reduceMotion]);

  const style = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return <Animated.View style={[styles.sleepFill, { backgroundColor: color }, style]} />;
}

// Soft expanding ring on the most recent recorded point of the line graph.
function PulseRing({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  React.useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(
      1100,
      withRepeat(
        withTiming(1, { duration: 1900, easing: Easing.out(Easing.quad) }),
        -1,
        false,
      ),
    );
  }, [progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - progress.value),
    transform: [{ scale: 1 + progress.value * 1.9 }],
  }));

  if (reduceMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pulseRing, { backgroundColor: color }, style]}
    />
  );
}

function DailyBarGraph({
  points,
  goal,
  color,
  ink,
  muted,
  line,
  formatValue,
}: {
  points: Array<{ date: string; value: number | null }>;
  goal: number;
  color: string;
  ink: string;
  muted: string;
  line: string;
  formatValue: (value: number) => string;
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(goal, ...points.map((point) => point.value ?? 0), 1);
  return (
    <View style={styles.graphWrap}>
      <View style={styles.barPlot}>
        {points.map((point, index) => {
          const height = point.value === null ? 0 : Math.max(4, (point.value / max) * 116);
          return (
            <View key={point.date} style={styles.barColumn}>
              <Animated.Text
                entering={
                  reduceMotion
                    ? undefined
                    : FadeInDown.delay(300 + index * 58).duration(420)
                }
                style={[styles.barValue, { color: muted }]}
                numberOfLines={1}
              >
                {point.value === null ? "—" : formatValue(point.value)}
              </Animated.Text>
              <View style={[styles.barTrack, { backgroundColor: line }]}>
                {point.value !== null ? (
                  <AnimatedBarFill
                    height={height}
                    color={color}
                    delay={120 + index * 58}
                  />
                ) : null}
              </View>
              <Animated.Text
                entering={
                  reduceMotion ? undefined : FadeIn.delay(200 + index * 40).duration(400)
                }
                style={[styles.dayLabel, { color: muted }]}
              >
                {dayLabel(point.date)}
              </Animated.Text>
            </View>
          );
        })}
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.delay(700).duration(500)}
        style={styles.goalLegend}
      >
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Daily steps</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Goal {formatValue(goal)}</Text>
      </Animated.View>
    </View>
  );
}

function DailyLineGraph({
  points,
  goal,
  color,
  ink,
  muted,
  line,
  formatValue,
}: {
  points: Array<{ date: string; value: number | null }>;
  goal: number;
  color: string;
  ink: string;
  muted: string;
  line: string;
  formatValue: (value: number) => string;
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(goal * 1.15, ...points.map((point) => point.value ?? 0), 1);
  const plotHeight = 132;
  const usableWidth = 100;
  const positions = points.map((point, index) => ({
    ...point,
    x: points.length <= 1 ? 50 : (index / (points.length - 1)) * usableWidth,
    y: point.value === null ? null : plotHeight - (point.value / max) * (plotHeight - 12),
  }));

  let latestIndex = -1;
  positions.forEach((point, index) => {
    if (point.y !== null) latestIndex = index;
  });

  return (
    <View style={styles.graphWrap}>
      <View style={[styles.linePlot, { height: plotHeight, borderBottomColor: line }]}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.delay(80).duration(600)}
          style={[styles.goalLine, { top: plotHeight - (goal / max) * (plotHeight - 12), borderColor: ink }]}
        />
        {positions.map((point, index) => {
          const next = positions[index + 1];
          if (point.y === null || !next || next.y === null) return null;
          const dx = next.x - point.x;
          const dy = next.y - point.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          return (
            <Animated.View
              // Opacity-only entrance keeps the rotate transform untouched.
              entering={
                reduceMotion
                  ? undefined
                  : FadeIn.delay(100 + index * 90).duration(520)
              }
              key={`segment-${point.date}`}
              style={[
                styles.lineSegment,
                {
                  left: `${(point.x + next.x) / 2 - length / 2}%`,
                  top: (point.y + next.y) / 2 - 1.5,
                  width: `${length}%`,
                  backgroundColor: color,
                  transform: [{ rotate: `${angle}rad` }],
                },
              ]}
            />
          );
        })}
        {positions.map((point, index) =>
          point.y === null ? null : (
            <Animated.View
              entering={
                reduceMotion
                  ? undefined
                  : ZoomIn.delay(160 + index * 90).duration(460).springify().damping(12)
              }
              key={point.date}
              style={[
                styles.linePointWrap,
                {
                  left: `${point.x}%`,
                  top: point.y - 5,
                },
              ]}
            >
              {index === latestIndex ? <PulseRing color={color} /> : null}
              <View
                style={[
                  styles.linePoint,
                  {
                    backgroundColor: color,
                    borderColor: ink,
                  },
                ]}
              />
            </Animated.View>
          ),
        )}
      </View>
      <View style={styles.lineValueRow}>
        {points.map((point, index) => (
          <Animated.View
            key={point.date}
            entering={
              reduceMotion
                ? undefined
                : FadeInDown.delay(260 + index * 55).duration(420)
            }
            style={styles.lineValueCell}
          >
            <Text style={[styles.lineValue, { color: muted }]} numberOfLines={1}>
              {point.value === null ? "—" : formatValue(point.value)}
            </Text>
            <Text style={[styles.dayLabel, { color: muted }]}>{dayLabel(point.date)}</Text>
          </Animated.View>
        ))}
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.delay(760).duration(500)}
        style={styles.goalLegend}
      >
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Water intake</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Goal {formatValue(goal)}</Text>
      </Animated.View>
    </View>
  );
}

function DailySleepGraph({
  points,
  goal,
  color,
  ink,
  muted,
  line,
}: {
  points: Array<{ date: string; value: number | null }>;
  goal: number;
  color: string;
  ink: string;
  muted: string;
  line: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.sleepGraph}>
      {points.map((point, index) => {
        const ratio = point.value === null ? 0 : Math.min(1, point.value / goal);
        return (
          <Animated.View
            key={point.date}
            entering={
              reduceMotion
                ? undefined
                : FadeInUp.delay(index * 48).duration(420)
            }
            style={styles.sleepRow}
          >
            <Text style={[styles.sleepDay, { color: muted }]}>{dayLabel(point.date)}</Text>
            <View style={[styles.sleepTrack, { backgroundColor: line }]}>
              {point.value !== null ? (
                <AnimatedSleepFill
                  ratio={ratio}
                  color={color}
                  delay={100 + index * 55}
                />
              ) : null}
            </View>
            <Animated.Text
              entering={
                reduceMotion ? undefined : FadeIn.delay(380 + index * 55).duration(420)
              }
              style={[styles.sleepValue, { color: point.value === null ? muted : ink }]}
            >
              {point.value === null ? "—" : formatDuration(point.value)}
            </Animated.Text>
          </Animated.View>
        );
      })}
      <Animated.View
        entering={reduceMotion ? undefined : FadeIn.delay(760).duration(500)}
        style={styles.goalLegend}
      >
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Recorded sleep</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Target {formatDuration(goal)}</Text>
      </Animated.View>
    </View>
  );
}

function dayLabel(value: string) {
  const date = new Date(`${value}T12:00:00+05:30`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { weekday: "short" });
}

const styles = StyleSheet.create({
  progressContent: { gap: 2, paddingBottom: 24 },
  nutritionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  nutritionMetric: { width: "47%", paddingVertical: 8 },
  nutritionLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  nutritionValue: { fontSize: 18, fontWeight: "700", marginTop: 5 },
  nutritionHint: { fontSize: 11, marginTop: 2 },
  intro: {
    paddingTop: 18,
    paddingBottom: 22,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
    marginBottom: 10,
  },
  headline: {
    fontSize: 37,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1.4,
  },
  introCopy: {
    fontSize: 13,
    lineHeight: 20,
    maxWidth: 310,
    marginTop: 10,
  },
  periodRow: {
    marginTop: 14,
    marginBottom: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  periodTitle: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  periodMeta: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  chartHeading: {
    marginBottom: 17,
  },
  chartNumber: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  chartUnit: {
    fontSize: 11,
    marginTop: 3,
  },
  graphWrap: {
    marginTop: 2,
  },
  barPlot: {
    height: 176,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 5,
  },
  barColumn: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  barValue: {
    fontSize: 8,
    minHeight: 14,
    textAlign: "center",
    marginBottom: 5,
  },
  barTrack: {
    height: 132,
    width: "72%",
    borderRadius: 9,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  barFill: {
    width: "100%",
    borderRadius: 9,
  },
  dayLabel: {
    fontSize: 9,
    fontWeight: "700",
    marginTop: 7,
  },
  goalLegend: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 14,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendDash: {
    width: 17,
    borderTopWidth: 1,
    borderStyle: "dashed",
    marginLeft: 8,
  },
  legendText: {
    fontSize: 9,
    fontWeight: "600",
  },
  linePlot: {
    position: "relative",
    borderBottomWidth: 1,
    marginHorizontal: 5,
  },
  goalLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: "dashed",
  },
  lineSegment: {
    position: "absolute",
    height: 3,
    borderRadius: 3,
  },
  linePointWrap: {
    position: "absolute",
    width: 10,
    height: 10,
    marginLeft: -5,
  },
  linePoint: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  pulseRing: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  lineValueRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginHorizontal: -2,
  },
  lineValueCell: {
    flex: 1,
    alignItems: "center",
  },
  lineValue: {
    fontSize: 8,
    marginTop: 6,
  },
  sleepGraph: {
    gap: 13,
    paddingTop: 4,
  },
  sleepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  sleepDay: {
    width: 31,
    fontSize: 10,
    fontWeight: "700",
  },
  sleepTrack: {
    flex: 1,
    height: 12,
    borderRadius: 8,
    overflow: "hidden",
  },
  sleepFill: {
    height: "100%",
    borderRadius: 8,
  },
  sleepValue: {
    width: 48,
    textAlign: "right",
    fontSize: 10,
    fontWeight: "700",
  },
  note: {
    fontSize: 10,
    lineHeight: 15,
    marginTop: 12,
  },
  bodyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bodyCopy: {
    flex: 1,
  },
  bodyLabel: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginBottom: 5,
  },
  bodyValue: {
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  bodyHint: {
    fontSize: 11,
    marginTop: 4,
  },
  bodyBadgeWrap: {
    marginLeft: 12,
  },
  bodyBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  bodyBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  syncInfoWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  syncInfoCopy: {
    flex: 1,
  },
  syncInfoTitle: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  syncInfoText: {
    fontSize: 11,
    lineHeight: 16,
  },
  syncInfoMeta: {
    fontSize: 10,
    lineHeight: 15,
    marginTop: 7,
    fontWeight: "600",
  },
  syncBadge: {
    minWidth: 54,
    height: 42,
    paddingHorizontal: 8,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  syncBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  disclaimer: {
    fontSize: 10,
    lineHeight: 15,
    marginTop: 12,
    marginBottom: 18,
  },
});