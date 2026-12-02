import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { AsyncView } from "../../src/components/ui/AsyncView";
import Card from "../../src/components/ui/Card";
import { Section } from "../../src/components/ui/Section";
import { UnavailableState } from "../../src/components/ui/states";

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

const na = (text: string) => <UnavailableState description={text} />;

type WeekPoint = { date: string; value: number };
type ManualSleepRow = {
  sleep_date: string;
  duration_min: number;
  created_at?: string;
};

function refreshIfAvailable(resource: unknown) {
  if (resource && typeof resource === "object" && "refresh" in resource) {
    const refresh = (resource as { refresh?: unknown }).refresh;
    if (typeof refresh === "function") void refresh.call(resource);
  }
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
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

export default function ProgressScreen() {
  const activity = useActivity();
  const hydration = useHydration();
  const sleep = useSleep();
  const body = useBody();
  const [manualSleepWeek, setManualSleepWeek] = useState<WeekPoint[]>([]);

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
      const loadManualSleepHistory = async () => {
        try {
          const { data: authData, error: authError } = await supabase.auth.getUser();
          if (authError) throw authError;
          if (!authData.user) {
            if (active) setManualSleepWeek([]);
            return;
          }

          const today = new Date();
          const from = new Date(today);
          from.setDate(from.getDate() - 6);

          const { data, error } = await supabase
            .from("manual_sleep_logs")
            .select("sleep_date, duration_min, created_at")
            .eq("user_id", authData.user.id)
            .gte("sleep_date", localDate(from))
            .lte("sleep_date", localDate(today))
            .order("sleep_date", { ascending: true })
            .order("created_at", { ascending: true });

          if (error) throw error;

          // One plotted value per night. If more than one entry exists for a
          // date, use the latest saved entry instead of adding overlapping sleep.
          const byDate = new Map<string, number>();
          for (const row of (data ?? []) as ManualSleepRow[]) {
            byDate.set(String(row.sleep_date), Number(row.duration_min) || 0);
          }

          if (active) {
            setManualSleepWeek(
              [...byDate.entries()]
                .map(([date, value]) => ({ date, value }))
                .filter((point) => point.value > 0),
            );
          }
        } catch (error) {
          console.warn("Unable to load manual sleep history for Progress:", error);
          if (active) setManualSleepWeek([]);
        }
      };

      void loadManualSleepHistory();
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <TabScreen title="Progress" subtitle="YOUR HEALTH, IN PERSPECTIVE" {...refreshProps(activity)}>
      <AsyncView
        resource={activity}
        unavailable={na("Your health progress will appear here as connected data becomes available.")}
      >
        {(a) => (
          <AsyncView resource={hydration} unavailable={na("Hydration data is currently unavailable.")}>
            {(h) => (
              <AsyncView resource={sleep} unavailable={na("Sleep data is currently unavailable.")}>
                {(s) => (
                  <AsyncView resource={body} unavailable={na("Body data is currently unavailable.")}>
                    {(b) => (
                      <ProgressContent
                        activity={a}
                        hydration={h}
                        sleep={s}
                        body={b}
                        manualSleepWeek={manualSleepWeek}
                      />
                    )}
                  </AsyncView>
                )}
              </AsyncView>
            )}
          </AsyncView>
        )}
      </AsyncView>
    </TabScreen>
  );
}

function ProgressContent({
  activity,
  hydration,
  sleep,
  body,
  manualSleepWeek,
}: {
  activity: ActivityData;
  hydration: HydrationData;
  sleep: SleepData;
  body: BodyData;
  manualSleepWeek: WeekPoint[];
}) {
  const brand = useBrand();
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
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return localDate(date);
  });

  const toMap = (items: WeekPoint[]) =>
    new Map(items.map((item) => [item.date, Number(item.value) || 0]));

  const stepMap = toMap(activityWeek);
  const waterMap = toMap(hydrationWeek);
  const connectedSleepMap = toMap(connectedSleepWeek);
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

  return (
    <>
      <View style={[styles.intro, { borderBottomColor: brand.line }]}>
        <Text style={[styles.eyebrow, { color: brand.soft }]}>VITA ANALYTICS</Text>
        <Text style={[styles.headline, { color: brand.ink }]}>Your health,{"\n"}day by day.</Text>
        <Text style={[styles.introCopy, { color: brand.soft }]}>
          Live seven-day patterns for movement, hydration and recovery. Each graph updates as new daily records arrive.
        </Text>
      </View>

      <View style={styles.periodRow}>
        <Text style={[styles.periodTitle, { color: brand.ink }]}>LAST 7 DAYS</Text>
        <Text style={[styles.periodMeta, { color: brand.soft }]}>ROLLING WEEK</Text>
      </View>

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
          <Text style={[styles.note, { color: brand.soft }]}>
            Manual sleep journal entries take priority. Connected sleep history is included when available from the health-data source.
          </Text>
        </Card>
      </Section>

      <Section title="Body trend" description="Your latest recorded weight and weekly direction.">
        <Card>
          <View style={styles.bodyRow}>
            <View style={styles.bodyCopy}>
              <Text style={[styles.bodyLabel, { color: brand.soft }]}>LATEST WEIGHT</Text>
              <Text style={[styles.bodyValue, { color: brand.ink }]}>
                {body.weightKg !== undefined ? `${formatNumber(body.weightKg, 1)} kg` : "—"}
              </Text>
              <Text style={[styles.bodyHint, { color: brand.soft }]}>
                {body.weekChangeKg !== undefined
                  ? `${body.weekChangeKg > 0 ? "+" : ""}${formatNumber(body.weekChangeKg, 1)} kg over the last week`
                  : "Add measurements to build your body trend"}
              </Text>
            </View>
            <View style={[styles.bodyBadge, { backgroundColor: brand.dark ? "#263B31" : "#EDF2E9" }]}>
              <Text style={[styles.bodyBadgeText, { color: brand.accent }]}>BODY</Text>
            </View>
          </View>
        </Card>
      </Section>

      <Text style={[styles.disclaimer, { color: brand.soft }]}>
        Graphs use recorded daily values only. Missing days remain visibly empty until your connected source or Vita journal supplies data.
      </Text>
    </>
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
  return (
    <View style={styles.chartHeading}>
      <Text style={[styles.chartNumber, { color }]}>{value}</Text>
      <Text style={[styles.chartUnit, { color: muted }]}>{unit}</Text>
    </View>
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
  const max = Math.max(goal, ...points.map((point) => point.value ?? 0), 1);
  return (
    <View style={styles.graphWrap}>
      <View style={styles.barPlot}>
        {points.map((point) => {
          const height = point.value === null ? 0 : Math.max(4, (point.value / max) * 116);
          return (
            <View key={point.date} style={styles.barColumn}>
              <Text style={[styles.barValue, { color: muted }]} numberOfLines={1}>
                {point.value === null ? "—" : formatValue(point.value)}
              </Text>
              <View style={[styles.barTrack, { backgroundColor: line }]}>
                {point.value !== null ? (
                  <View style={[styles.barFill, { height, backgroundColor: color }]} />
                ) : null}
              </View>
              <Text style={[styles.dayLabel, { color: muted }]}>{dayLabel(point.date)}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.goalLegend}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Daily steps</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Goal {formatValue(goal)}</Text>
      </View>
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
  const max = Math.max(goal * 1.15, ...points.map((point) => point.value ?? 0), 1);
  const plotHeight = 132;
  const usableWidth = 100;
  const positions = points.map((point, index) => ({
    ...point,
    x: points.length <= 1 ? 50 : (index / (points.length - 1)) * usableWidth,
    y: point.value === null ? null : plotHeight - (point.value / max) * (plotHeight - 12),
  }));

  return (
    <View style={styles.graphWrap}>
      <View style={[styles.linePlot, { height: plotHeight, borderBottomColor: line }]}>
        <View style={[styles.goalLine, { top: plotHeight - (goal / max) * (plotHeight - 12), borderColor: ink }]} />
        {positions.map((point, index) => {
          const next = positions[index + 1];
          if (point.y === null || !next || next.y === null) return null;
          const dx = next.x - point.x;
          const dy = next.y - point.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          return (
            <View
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
        {positions.map((point) =>
          point.y === null ? null : (
            <View
              key={point.date}
              style={[
                styles.linePoint,
                {
                  left: `${point.x}%`,
                  top: point.y - 5,
                  backgroundColor: color,
                  borderColor: ink,
                },
              ]}
            />
          ),
        )}
      </View>
      <View style={styles.lineValueRow}>
        {points.map((point) => (
          <View key={point.date} style={styles.lineValueCell}>
            <Text style={[styles.lineValue, { color: muted }]} numberOfLines={1}>
              {point.value === null ? "—" : formatValue(point.value)}
            </Text>
            <Text style={[styles.dayLabel, { color: muted }]}>{dayLabel(point.date)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.goalLegend}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Water intake</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Goal {formatValue(goal)}</Text>
      </View>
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
  return (
    <View style={styles.sleepGraph}>
      {points.map((point) => {
        const ratio = point.value === null ? 0 : Math.min(1, point.value / goal);
        return (
          <View key={point.date} style={styles.sleepRow}>
            <Text style={[styles.sleepDay, { color: muted }]}>{dayLabel(point.date)}</Text>
            <View style={[styles.sleepTrack, { backgroundColor: line }]}>
              {point.value !== null ? (
                <View style={[styles.sleepFill, { width: `${ratio * 100}%`, backgroundColor: color }]} />
              ) : null}
            </View>
            <Text style={[styles.sleepValue, { color: point.value === null ? muted : ink }]}>
              {point.value === null ? "—" : formatDuration(point.value)}
            </Text>
          </View>
        );
      })}
      <View style={styles.goalLegend}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={[styles.legendText, { color: muted }]}>Recorded sleep</Text>
        <View style={[styles.legendDash, { borderColor: ink }]} />
        <Text style={[styles.legendText, { color: muted }]}>Target {formatDuration(goal)}</Text>
      </View>
    </View>
  );
}

function dayLabel(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { weekday: "short" });
}

const styles = StyleSheet.create({
  intro: {
    paddingTop: 12,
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
    fontSize: 35,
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
    marginBottom: 15,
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
    height: 124,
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
  linePoint: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    marginLeft: -5,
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
  bodyBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  bodyBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  disclaimer: {
    fontSize: 10,
    lineHeight: 15,
    marginTop: 12,
    marginBottom: 18,
  },
});
