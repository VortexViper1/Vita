import React, { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../../theme/ThemeProvider";
import { borderWidth, spacing } from "../../theme/spacing";
import Card from "./Card";
import { Text } from "./Text";

type StatusTone = "neutral" | "positive" | "attention" | "negative";
type MetricSize = "default" | "small";

export interface MetricProps {
  label: string;
  value?: string | number;
  unit?: string;
  context?: string;
  status?: string;
  statusTone?: StatusTone;
  size?: MetricSize;
  /** Glass tile. Without it, the original ruled layout. */
  tile?: boolean;
  /** Forces a tile to be square. Put two per row for the 2-column grid. */
  square?: boolean;
  /** Colors the label (and icon slot), e.g. a ring color. */
  accent?: string;
  icon?: React.ReactNode;
}

const PRESS_SPRING = { mass: 0.75, stiffness: 220, damping: 20 };

function Metric({
  label,
  value,
  unit,
  context,
  status,
  statusTone = "neutral",
  size = "default",
  tile = false,
  square = false,
  accent,
  icon,
}: MetricProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const pressed = useSharedValue(0);
  const valueOpacity = useSharedValue(1);
  const pulse = useSharedValue(0);

  const statusColor = {
    neutral: colors.inkSoft,
    positive: colors.green,
    attention: colors.amber,
    negative: colors.red,
  }[statusTone];

  const displayValue =
    value === undefined || value === null || (typeof value === "number" && !Number.isFinite(value))
      ? "—"
      : String(value);

  const spokenValue =
    displayValue === "—" ? "no data" : unit ? `${displayValue} ${unit}` : displayValue;
  const supportingText = context ?? status;
  // Speak the status too, even when context replaces it on screen.
  const a11yLabel = [`${label}: ${spokenValue}`, context, status].filter(Boolean).join(". ");

  const highlightColor = accent ?? colors.green;

  // Soften value changes. Skipped on first render.
  const previousValue = useRef(displayValue);
useEffect(() => {
  if (previousValue.current === displayValue) return;

  previousValue.current = displayValue;

  if (reduceMotion) {
    valueOpacity.value = 1;
    return;
  }

  valueOpacity.value = 0.45;
  valueOpacity.value = withTiming(1, {
    duration: 320,
    easing: Easing.out(Easing.quad),
  });
}, [displayValue, valueOpacity, reduceMotion]);

  // Three pulses for statuses that need a look, then rest.
useEffect(() => {
  cancelAnimation(pulse);
  pulse.value = 0;

  const needsAttention =
    statusTone === "attention" || statusTone === "negative";

  if (reduceMotion || !status || !needsAttention) return;

  pulse.value = withRepeat(
    withTiming(1, {
      duration: 700,
      easing: Easing.inOut(Easing.sin),
    }),
    6,
    true,
  );

  return () => cancelAnimation(pulse);
}, [status, statusTone, reduceMotion, pulse]);

  useEffect(
    () => () => {
      cancelAnimation(pressed);
      cancelAnimation(valueOpacity);
      cancelAnimation(pulse);
    },
    [pressed, valueOpacity, pulse],
  );

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * 0.025 }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.1 + pressed.value * 0.12,
  }));
  const valueStyle = useAnimatedStyle(() => ({
    opacity: valueOpacity.value,
  }));
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.3 }],
  }));

  const content = (
    <>
      <View style={styles.header}>
        {icon ? <View style={styles.iconSlot}>{icon}</View> : null}

        <Text
          variant="bodySmall"
          style={{ color: highlightColor, fontWeight: accent ? "700" : "500" }}
        >
          {label}
        </Text>

        {status ? (
          <Animated.View
            style={[styles.statusIndicator, { backgroundColor: statusColor }, dotStyle]}
          />
        ) : null}
      </View>

      <View style={styles.bottom}>
        <View style={styles.valueRow}>
          <Animated.View style={valueStyle}>
            <Text
              variant={size === "small" ? "metricSmall" : "metric"}
              style={styles.metricValue}
            >
              {displayValue}
            </Text>
          </Animated.View>

          {unit ? (
            <Text tone="secondary" style={styles.unit}>
              {unit}
            </Text>
          ) : null}
        </View>

        {supportingText ? (
          <Text
            variant="bodySmall"
            style={{ color: status !== undefined ? statusColor : colors.inkSoft }}
          >
            {supportingText}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (!tile) {
    return (
      <Animated.View
entering={
  reduceMotion
    ? undefined
    : FadeInDown.duration(420).springify()
}
        accessible
        accessibilityLabel={a11yLabel}
        style={[
          styles.container,
          {
            borderTopWidth: borderWidth.hairline,
            borderTopColor: colors.line,
            paddingTop: spacing.md,
          },
        ]}
      >
        {content}
      </Animated.View>
    );
  }

  return (
    // Entrance and press sit on separate views so their transforms don't collide.
    <Animated.View entering={FadeInDown.duration(420)} style={styles.fill}>
      <Animated.View style={[styles.fill, pressStyle]}>
        <Pressable
          accessible
          accessibilityRole="summary"
          accessibilityLabel={a11yLabel}
onPressIn={() => {
  if (reduceMotion) return;
  pressed.value = withSpring(1, PRESS_SPRING);
}}
onPressOut={() => {
  if (reduceMotion) return;
  pressed.value = withSpring(0, PRESS_SPRING);
}}
          style={styles.fill}
        >
          <Card
            style={[styles.container, styles.tile, square && styles.square, styles.card]}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.glow, { backgroundColor: highlightColor }, glowStyle]}
            />

            {/* Opacity on the wrapper works with any color format. */}
            <View pointerEvents="none" style={styles.tint}>
              <LinearGradient
                colors={[highlightColor, "transparent"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.7, y: 0.7 }}
                style={StyleSheet.absoluteFill}
              />
            </View>

            <View style={styles.content}>{content}</View>

            <View
              pointerEvents="none"
              style={[styles.accentLine, { backgroundColor: highlightColor }]}
            />
          </Card>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

export default Metric;
export { Metric };

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  container: {
    flex: 1,
    gap: spacing.xs,
  },
  tile: {
    justifyContent: "space-between",
    overflow: "hidden",
    position: "relative",
  },
  card: {
    minHeight: 148,
  },
  square: {
    aspectRatio: 1,
  },
  tint: {
    ...StyleSheet.absoluteFill,
    opacity: 0.09,
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
    gap: spacing.md,
    zIndex: 2,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
  },
  iconSlot: {
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: {
    gap: spacing.xs,
  },
  valueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
  },
  metricValue: {
    fontVariant: ["tabular-nums"],
  },
  unit: {
    marginLeft: spacing.xs,
  },
  glow: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 100,
    top: -48,
    right: -38,
  },
  accentLine: {
    position: "absolute",
    top: 0,
    left: spacing.lg,
    width: 34,
    height: 2,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    opacity: 0.9,
  },
  statusIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginLeft: "auto",
  },
});