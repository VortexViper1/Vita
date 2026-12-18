import React from "react";
import { useFocusEffect } from "expo-router";
import {
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  FadeInRight,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";
import { supabase } from "../../src/lib/supabase";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { RingHero } from "../../src/components/ui/Ringhero";
import { AsyncView } from "../../src/components/ui/AsyncView";
import { BarChart } from "../../src/components/ui/BarChart";
import Card from "../../src/components/ui/Card";
import { ListRow } from "../../src/components/ui/ListRow";
import { Metric } from "../../src/components/ui/Metric";
import { PhotoStack } from "../../src/components/ui/Photostack";
import { Section } from "../../src/components/ui/Section";
import { Text } from "../../src/components/ui/Text";
import { UnavailableState } from "../../src/components/ui/states";

import {
  formatClock,
  formatDuration,
  formatNumber,
  progressOf,
} from "../../src/data/format";
import { useActivity } from "../../src/data/hooks";
import { refreshProps } from "../../src/data/resource";
import type { ActivityData } from "../../src/data/types";

import { useTheme } from "../../src/theme/ThemeProvider";
import { layout } from "../../src/theme/spacing";

// Placeholder daily goals for the rings; move to settings later.
const ENERGY_GOAL_KCAL = 500;
const WORKOUT_GOAL_MIN = 30;

// Same image structure used in the working Progress screen.
const SUGGESTIONS = [
  {
    title: "Strength",
    subtitle: "Build strength",
    image: {
      uri: "https://images.pexels.com/photos/7551226/pexels-photo-7551226.jpeg?auto=compress&cs=tinysrgb&w=1000&h=1000&fit=crop",
    },
  },
  {
    title: "Run",
    subtitle: "Improve endurance",
    image: {
      uri: "https://images.pexels.com/photos/30290631/pexels-photo-30290631.jpeg?auto=compress&cs=tinysrgb&w=1000&h=1000&fit=crop",
    },
  },
  {
    title: "Yoga",
    subtitle: "Mobility & recovery",
    image: {
      uri: "https://images.pexels.com/photos/8436400/pexels-photo-8436400.jpeg?auto=compress&cs=tinysrgb&w=1000&h=1000&fit=crop",
    },
  },
];

const sectionMotion = (delay: number) =>
  FadeInDown.delay(delay)
    .duration(560)
    .springify()
    .damping(19)
    .reduceMotion(ReduceMotion.System);

export default function ActivityScreen() {
  const activity = useActivity();

  return (
    <TabScreen title="Activity" subtitle="CORE" {...refreshProps(activity)}>
      <AsyncView
        resource={activity}
        unavailable={
          <UnavailableState description="Steps, distance, calories and workouts will be connected to your health data." />
        }
      >
        {(data) => <ActivityContent data={data} />}
      </AsyncView>
    </TabScreen>
  );
}

function ActivityContent({ data }: { data: ActivityData }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [heightCm, setHeightCm] = React.useState<number | null>(null);

  // Reload the saved height whenever the Activity tab comes back into focus.
  // This also picks up height edits or deletion made on the Body screen.
  useFocusEffect(
    React.useCallback(() => {
      let active = true;

      async function loadHeight() {
        try {
          const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

          if (sessionError) throw sessionError;

          const user = sessionData.session?.user;
          if (!user) {
            if (active) setHeightCm(null);
            return;
          }

          const { data: profile, error } = await supabase
            .from("profiles")
            .select("height_cm")
            .eq("id", user.id)
            .maybeSingle();

          if (error) throw error;

          if (active) {
            setHeightCm(
              profile?.height_cm != null &&
                Number.isFinite(Number(profile.height_cm))
                ? Number(profile.height_cm)
                : null,
            );
          }
        } catch (error) {
          console.error("Activity screen: height loading failed:", error);
        }
      }

      void loadHeight();

      return () => {
        active = false;
      };
    }, []),
  );

  const stackSize =
    Math.min(width, layout.maxContentWidth) - layout.screenPadding * 2;

  const workouts = data.workouts ?? [];

  const workoutMin = workouts.reduce(
    (sum, workout) => sum + workout.durationMin,
    0,
  );

  const kcal = data.activeKcal ?? 0;

  // Prefer a real device distance when it contains a positive reading.
  // If the device reports zero or no distance, estimate from steps and saved height.
  const deviceDistanceKm = Number(data.distanceKm);
  const hasDeviceDistance =
    Number.isFinite(deviceDistanceKm) && deviceDistanceKm > 0;

  const estimatedDistanceKm =
    heightCm !== null && heightCm > 0 && data.steps > 0
      ? (data.steps * heightCm * 0.415) / 100000
      : undefined;

  const finalDistanceKm = hasDeviceDistance
    ? deviceDistanceKm
    : estimatedDistanceKm;

  /*
   * If workouts exist:
   *   Show today's workouts.
   *
   * If no workouts exist:
   *   Show the image-based Discover cards.
   */
  const stackItems =
    workouts.length > 0
      ? workouts.map((workout) => ({
          title: workout.name,
          subtitle: `${formatClock(workout.startedAt)} · ${formatDuration(
            workout.durationMin,
          )}`,
        }))
      : SUGGESTIONS;

  return (
    <>
      <Animated.View
        entering={sectionMotion(0)}
        layout={LinearTransition.springify().damping(20)}
        style={styles.heroMotion}
      >
        <RingHero
          rings={[
            {
              label: "Steps",
              value: `${formatNumber(data.steps)} / ${formatNumber(
                data.stepGoal,
              )}`,
              color: colors.ringMove,
              progress: progressOf(data.steps, data.stepGoal),
            },
            {
              label: "Active energy",
              value: `${formatNumber(kcal)} kcal`,
              color: colors.ringExercise,
              progress: progressOf(kcal, ENERGY_GOAL_KCAL),
            },
            {
              label: "Workouts",
              value: formatDuration(workoutMin),
              color: colors.ringStand,
              progress: progressOf(workoutMin, WORKOUT_GOAL_MIN),
            },
          ]}
        />
      </Animated.View>

      <Animated.View
        entering={sectionMotion(110)}
        layout={LinearTransition.springify().damping(20)}
        style={styles.grid}
      >
        <View style={styles.cell}>
          <Metric
            tile
            square
            size="small"
            label="Distance"
            accent={colors.ringMove}
            value={
              finalDistanceKm !== undefined
                ? formatNumber(finalDistanceKm, 2)
                : undefined
            }
            unit={finalDistanceKm !== undefined ? "km" : undefined}
            context={
              hasDeviceDistance
                ? "From your device"
                : estimatedDistanceKm !== undefined
                  ? "Estimated from steps & height"
                  : heightCm === null
                    ? "Add height to estimate"
                    : "No distance data"
            }
          />
        </View>
      </Animated.View>

      <Animated.View
        entering={sectionMotion(210)}
        layout={LinearTransition.springify().damping(20)}
      >
        <Section
          title={workouts.length > 0 ? "Today's workouts" : "Discover"}
          description="Tap the stack to flip through."
        >
          <PhotoStack size={stackSize} items={stackItems} />
        </Section>
      </Animated.View>

      {data.week && data.week.length > 0 ? (
        <Animated.View
          entering={sectionMotion(310)}
          layout={LinearTransition.springify().damping(20)}
        >
          <Section
            title="Last 7 days"
            description={`Line marks your ${formatNumber(
              data.stepGoal,
            )} step goal`}
          >
            <Card>
              <BarChart
                title="Steps over the last 7 days"
                data={data.week}
                goal={data.stepGoal}
                color={colors.ringMove}
                formatValue={(value) => `${formatNumber(value)} steps`}
              />
            </Card>
          </Section>
        </Animated.View>
      ) : null}

      {data.workouts ? (
        <Animated.View
          entering={sectionMotion(410)}
          layout={LinearTransition.springify().damping(20)}
        >
          <Section title="Workouts">
            {workouts.length === 0 ? (
              <Animated.View
                entering={FadeInDown.duration(380).reduceMotion(
                  ReduceMotion.System,
                )}
              >
                <Text tone="secondary">No workouts recorded today.</Text>
              </Animated.View>
            ) : (
              <Card>
                {workouts.map((workout, index) => (
                  <Animated.View
                    key={workout.id}
                    entering={FadeInRight.delay(index * 65)
                      .duration(420)
                      .springify()
                      .damping(20)
                      .reduceMotion(ReduceMotion.System)}
                    layout={LinearTransition.springify().damping(20)}
                  >
                    <ListRow
                      label={workout.name}
                      description={`${formatClock(
                        workout.startedAt,
                      )} · ${formatDuration(workout.durationMin)}`}
                      value={
                        workout.activeKcal !== undefined
                          ? `${formatNumber(workout.activeKcal)} kcal`
                          : undefined
                      }
                      last={index === workouts.length - 1}
                    />
                  </Animated.View>
                ))}
              </Card>
            )}
          </Section>
        </Animated.View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  heroMotion: {
    width: "100%",
  },
  grid: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: layout.tileGap,
    marginTop: layout.tileGap,
  },
  cell: {
    flex: 1,
  },
});
