
import React, { useEffect, useMemo } from "react";
import {
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { LinearGradient } from "expo-linear-gradient";

import { radius, spacing } from "../../theme/spacing";
import { useTheme } from "../../theme/ThemeProvider";
import { ActivityRings } from "../ui/Activityrings";
import Card from "../ui/Card";
import { Text } from "../ui/Text";

export interface HeroRing {
  label: string;
  value: string;
  color: string;
  /** Progress from 0 to 1. */
  progress: number;
}

interface RingHeroProps {
  rings: HeroRing[];
  size?: number;
}

function AmbientGlow({ color }: { color: string }) {
  const pulse = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    cancelAnimation(pulse);

    if (reduceMotion) {
      pulse.value = 0.5;
      return;
    }

    pulse.value = withRepeat(
      withTiming(1, {
        duration: 3600,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );

    return () => cancelAnimation(pulse);
  }, [pulse, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.045 + pulse.value * 0.085,
    transform: [{ scale: 0.94 + pulse.value * 0.1 }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ambientGlow,
        { backgroundColor: color },
        animatedStyle,
      ]}
    />
  );
}

function RingLegendItem({
  ring,
  index,
}: {
  ring: HeroRing;
  index: number;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const percentage = Math.round(
    Math.max(0, Math.min(1, ring.progress)) * 100,
  );

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInUp
              .delay(260 + index * 100)
              .duration(520)
              .springify()
              .damping(19)
      }
      style={styles.legendItem}
    >
      <View style={styles.legendHeader}>
        <View
          style={[
            styles.dotOuter,
            {
              borderColor: ring.color,
              backgroundColor: colors.surfaceMuted,
            },
          ]}
        >
          <View
            style={[
              styles.dot,
              { backgroundColor: ring.color },
            ]}
          />
        </View>

        <Text
          variant="bodySmall"
          tone="secondary"
          style={styles.legendLabel}
          numberOfLines={1}
        >
          {ring.label}
        </Text>
      </View>

      <View style={styles.valueRow}>
        <Text
          variant="metricSmall"
          style={[
            styles.metricValue,
            { color: colors.text },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {ring.value}
        </Text>

        <View style={styles.progressInfo}>
          <Text
            variant="caption"
            style={{ color: ring.color }}
          >
            {percentage}%
          </Text>

          <View
            style={[
              styles.valueAccent,
              { backgroundColor: ring.color },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

export function RingHero({
  rings,
  size = 150,
}: RingHeroProps) {
  const { colors, resolvedMode } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // All hooks are deliberately called before the empty-state return.
  const activityRings = useMemo(
    () =>
      rings.map((ring, index) => ({
        id: `${ring.label}-${index}`,
        label: ring.label,
        color: ring.color,
        progress: Math.max(0, Math.min(1, ring.progress)),
      })),
    [rings],
  );

  const isDark = resolvedMode === "dark";
  const primaryColor = rings[0]?.color ?? colors.primary;

  const compact = screenWidth < 390;

  const ringSize = Math.max(
    112,
    Math.min(
      size,
      screenWidth < 360 ? 132 : 170,
    ),
  );

  if (!rings || rings.length === 0) {
    return null;
  }

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown
              .duration(650)
              .springify()
              .damping(19)
      }
    >
      <Card
        accessible
        accessibilityLabel={rings
          .map((ring) => `${ring.label}: ${ring.value}`)
          .join(". ")}
        style={[
          styles.card,
          compact && styles.compactCard,
        ]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[
            colors.glassGradientStart,
            colors.glassGradientEnd,
            "transparent",
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.cardGradient}
        />

        <AmbientGlow color={primaryColor} />

        <View style={styles.ringContainer}>
          <View
            pointerEvents="none"
            style={[
              styles.ringBackdrop,
              {
                backgroundColor: isDark
                  ? "rgba(69,240,172,0.045)"
                  : "rgba(19,166,107,0.04)",
              },
            ]}
          />

          <ActivityRings
            size={ringSize}
            stroke={rings.length > 1 ? 16 : 24}
            gap={4}
            duration={reduceMotion ? 0 : 1250}
            rings={activityRings}
            ambientMotion={!reduceMotion}
            accessibilityLabel="Daily activity goals"
          />

          <View
            pointerEvents="none"
            style={[
              styles.ringOutline,
              {
                width: ringSize + 12,
                height: ringSize + 12,
                borderRadius: radius.pill,
                borderColor: isDark
                  ? "rgba(160,255,205,0.14)"
                  : "rgba(20,110,70,0.13)",
              },
            ]}
          />
        </View>

        <View
          style={[
            styles.divider,
            {
              backgroundColor: colors.lineStrong,
            },
          ]}
        />

        <View style={styles.legend}>
          {rings.map((ring, index) => (
            <RingLegendItem
              key={`${ring.label}-${index}`}
              ring={ring}
              index={index}
            />
          ))}
        </View>

        <View
          pointerEvents="none"
          style={[
            styles.topHighlight,
            {
              backgroundColor: colors.glassHighlight,
            },
          ]}
        />
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    overflow: "hidden",
    position: "relative",
  },

  compactCard: {
    gap: spacing.md,
  },

  cardGradient: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card,
  },

  ambientGlow: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 100,
    top: -80,
    left: -70,
  },

  ringContainer: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },

  ringBackdrop: {
    position: "absolute",
    width: "90%",
    height: "90%",
    borderRadius: radius.pill,
  },

  ringOutline: {
    position: "absolute",
    borderWidth: 1,
  },

  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
    marginVertical: spacing.md,
    opacity: 0.8,
  },

  legend: {
    flex: 1,
    gap: spacing.lg,
    justifyContent: "center",
    minWidth: 0,
  },

  legendItem: {
    gap: spacing.xs,
    minWidth: 0,
  },

  legendHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },

  dotOuter: {
    width: 19,
    height: 19,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },

  legendLabel: {
    flex: 1,
  },

  valueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },

  metricValue: {
    flexShrink: 1,
    letterSpacing: -0.8,
  },

  progressInfo: {
    alignItems: "flex-end",
    gap: 4,
  },

  valueAccent: {
    width: 17,
    height: 3,
    borderRadius: radius.pill,
    opacity: 0.9,
  },

  topHighlight: {
    position: "absolute",
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    height: 1,
    opacity: 0.22,
  },
});
