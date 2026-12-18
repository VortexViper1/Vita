import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

import {
  averageOfPrevious,
  compareToAverage,
  describeWeekChange,
  formatDuration,
  formatNumber,
  formatPercent,
  formatVolume,
  progressOf,
} from "../../data/format";
import type {
  ActivityData,
  BodyData,
  HydrationData,
  SleepData,
} from "../../data/types";
import { spacing } from "../../theme/spacing";
import Metric from "../ui/Metric";
import { ProgressLine } from "../ui/ProgressBar";

const WEEKLY_AVERAGE = "your weekly average";

type AnimatedHeadlineProps = {
  children: React.ReactNode;
  style?: ViewStyle;
};

/**
 * Small, quiet entrance motion for headline content.
 * The native driver keeps the animation smooth without changing metric values.
 */
function HeadlineFrame({ children, style }: AnimatedHeadlineProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start();

    return () => {
      animation.stop();
    };
  }, [progress]);

  return (
    <Animated.View
      style={[
        styles.headlineFrame,
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [7, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

type GoalProgressProps = {
  value: number;
  label: string;
  caption: string;
};

function GoalProgress({ value, label, caption }: GoalProgressProps) {
  return (
    <View style={styles.progressWrap}>
      <ProgressLine
        style={styles.progress}
        value={value}
        label={label}
        caption={caption}
      />
    </View>
  );
}

function joinContext(parts: (string | undefined)[]): string | undefined {
  const text = parts.filter(Boolean).join(" · ");
  return text.length > 0 ? text : undefined;
}

export function StepsHeadline({ data }: { data: ActivityData }) {
  const progress = progressOf(data.steps, data.stepGoal);
  const goal = formatNumber(data.stepGoal);
  const progressLabel = formatPercent(progress);

  const context = compareToAverage(
    data.steps,
    averageOfPrevious(data.week),
    WEEKLY_AVERAGE,
  );

  return (
    <HeadlineFrame>
      <Metric
        label="Steps"
        value={formatNumber(data.steps)}
        unit="steps"
        context={context}
      />

      <GoalProgress
        value={progress}
        label={`Steps: ${progressLabel} of your ${goal} goal`}
        caption={`${progressLabel} of ${goal} goal`}
      />
    </HeadlineFrame>
  );
}

export function HydrationHeadline({ data }: { data: HydrationData }) {
  const intake = formatVolume(data.intakeMl);
  const target = formatVolume(data.targetMl);
  const progress = progressOf(data.intakeMl, data.targetMl);
  const progressLabel = formatPercent(progress);
  const targetText = `${target.value} ${target.unit}`;

  return (
    <HeadlineFrame>
      <Metric label="Water" value={intake.value} unit={intake.unit} />

      <GoalProgress
        value={progress}
        label={`Water: ${progressLabel} of your ${targetText} target`}
        caption={`${progressLabel} of ${targetText} target`}
      />
    </HeadlineFrame>
  );
}

export function SleepHeadline({ data }: { data: SleepData }) {
  const target = data.targetMin;
  const progress =
    target !== undefined && target > 0
      ? progressOf(data.durationMin, target)
      : undefined;
  const progressLabel =
    progress !== undefined ? formatPercent(progress) : undefined;

  const context = joinContext([
    data.score !== undefined
      ? `Sleep score ${formatNumber(data.score)}`
      : undefined,
    compareToAverage(
      data.durationMin,
      averageOfPrevious(data.week),
      WEEKLY_AVERAGE,
    ),
  ]);

  return (
    <HeadlineFrame>
      <Metric
        label="Last night"
        value={formatDuration(data.durationMin)}
        context={context}
      />

      {target !== undefined && target > 0 && progress !== undefined ? (
        <GoalProgress
          value={progress}
          label={`Sleep: ${progressLabel} of your ${formatDuration(
            target,
          )} target`}
          caption={`${progressLabel} of ${formatDuration(target)} target`}
        />
      ) : null}
    </HeadlineFrame>
  );
}

export function WeightHeadline({ data }: { data: BodyData }) {
  const hasWeight = data.weightKg !== undefined;

  const context = joinContext([
    data.weekChangeKg !== undefined
      ? describeWeekChange(data.weekChangeKg)
      : !hasWeight
        ? "No weight data available"
        : undefined,
    data.bmi !== undefined ? `BMI ${formatNumber(data.bmi, 1)}` : undefined,
  ]);

  return (
    <HeadlineFrame>
      <Metric
        label="Weight"
        value={hasWeight ? formatNumber(data.weightKg!, 1) : "—"}
        unit={hasWeight ? "kg" : undefined}
        context={context}
      />
    </HeadlineFrame>
  );
}

const styles = StyleSheet.create({
  headlineFrame: {
    width: "100%",
  },
  progressWrap: {
    marginTop: spacing.md,
  },
  progress: {
    marginTop: spacing.xs,
  },
});
