
import React, { useEffect } from "react";
import {
  StyleSheet,
  View,
  AccessibilityInfo,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { formatWeekday } from "../../data/format";
import type { TrendPoint } from "../../data/types";
import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/spacing";
import { Text } from "./Text";

interface BarChartProps {
  /** Oldest first; the last point is highlighted as the current day. */
  data: TrendPoint[];
  /** Reference line (e.g. a daily goal), in the same unit as the data. */
  goal?: number;
  height?: number;
  /** Highlight color for today. Defaults to the accent. */
  color?: string;
  /** Spoken value for one bar, e.g. "6,200 steps". */
  formatValue: (value: number) => string;
  /** Spoken chart title. The whole chart reads as one sentence. */
  title: string;
}

interface AnimatedBarProps {
  value: number;
  max: number;
  height: number;
  color: string;
  mutedColor: string;
  index: number;
  isLatest: boolean;
}

function AnimatedBar({
  value,
  max,
  height,
  color,
  mutedColor,
  index,
  isLatest,
}: AnimatedBarProps) {
  const progress = useSharedValue(0);
  const glowProgress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    glowProgress.value = 0;

    progress.value = withDelay(
      index * 65,
      withTiming(Math.max(0, value / max), {
        duration: 850,
        easing: Easing.out(Easing.cubic),
      })
    );

    if (isLatest) {
      glowProgress.value = withDelay(
        index * 65 + 650,
        withTiming(1, {
          duration: 500,
          easing: Easing.out(Easing.quad),
        })
      );
    }
  }, [value, max, index, isLatest, progress, glowProgress]);

  const animatedBarStyle = useAnimatedStyle(() => ({
    height: Math.max(5, progress.value * height),
    opacity: 0.35 + progress.value * 0.65,
  }));

  const animatedGlowStyle = useAnimatedStyle(() => ({
    opacity: glowProgress.value * 0.32,
    transform: [
      { scale: 0.85 + glowProgress.value * 0.25 },
    ],
  }));

  const barColor = isLatest ? color : mutedColor;

  return (
    <View style={styles.slot}>
      {isLatest && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.barGlow,
            { backgroundColor: color },
            animatedGlowStyle,
          ]}
        />
      )}

      <Animated.View
        style={[
          styles.bar,
          animatedBarStyle,
          { backgroundColor: barColor },
          isLatest && styles.currentBar,
        ]}
      >
        {isLatest && (
          <LinearGradient
            colors={[
              "rgba(255,255,255,0.38)",
              "rgba(255,255,255,0.02)",
            ]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
      </Animated.View>
    </View>
  );
}

function AnimatedGoalLine({
  bottom,
  color,
}: {
  bottom: number;
  color: string;
}) {
  const reveal = useSharedValue(0);

  useEffect(() => {
    reveal.value = 0;
    reveal.value = withDelay(
      450,
      withTiming(1, {
        duration: 650,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [bottom, reveal]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: reveal.value }],
    opacity: reveal.value * 0.7,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.goalLine,
        { bottom, backgroundColor: color },
        animatedStyle,
      ]}
    />
  );
}

/** Premium animated daily trend chart. */
export function BarChart({
  data,
  goal,
  height = 120,
  color,
  formatValue,
  title,
}: BarChartProps) {
  const { colors } = useTheme();

  const max = Math.max(
    goal ?? 0,
    ...data.map((point) => point.value),
    1
  );

  if (data.length === 0) {
    return null;
  }

  const summary = data
    .map(
      (point) =>
        `${formatWeekday(point.date)}: ${formatValue(point.value)}`
    )
    .join(". ");

  const accent = color ?? colors.primary;
  const goalBottom =
    goal !== undefined && goal > 0
      ? Math.min(height, (goal / max) * height)
      : 0;

  return (
    <Animated.View
      entering={FadeInDown.duration(450).springify().damping(18)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${title}. ${summary}`}
    >
      <View style={{ height }}>
        <View style={[styles.bars, { height }]}>
          {data.map((point, index) => {
            const isLatest = index === data.length - 1;

            return (
              <Animated.View
                key={point.date}
                entering={FadeInDown.delay(index * 45)
                  .duration(350)
                  .springify()}
                style={styles.barSlot}
              >
                <AnimatedBar
                  value={point.value}
                  max={max}
                  height={height}
                  color={accent}
                  mutedColor={colors.surfaceMuted}
                  index={index}
                  isLatest={isLatest}
                />
              </Animated.View>
            );
          })}
        </View>

        {goal !== undefined && goal > 0 && (
          <AnimatedGoalLine
            bottom={goalBottom}
            color={colors.textMuted}
          />
        )}
      </View>

      <View style={styles.labels}>
        {data.map((point, index) => (
          <Text
            key={point.date}
            variant="caption"
            tone={index === data.length - 1 ? "primary" : "muted"}
            style={styles.label}
          >
            {formatWeekday(point.date)}
          </Text>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  barSlot: {
    flex: 1,
    height: "100%",
  },
  slot: {
    flex: 1,
    height: "100%",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  bar: {
    width: "75%",
    maxWidth: 32,
    minHeight: 5,
    borderRadius: 10,
    overflow: "hidden",
  },
  currentBar: {
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  barGlow: {
    position: "absolute",
    bottom: 0,
    width: "90%",
    height: "85%",
    borderRadius: 16,
  },
  goalLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    transformOrigin: "left",
  },
  labels: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  label: {
    flex: 1,
    textAlign: "center",
  },
});
