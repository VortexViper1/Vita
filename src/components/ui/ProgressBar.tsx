
import React, { useEffect } from "react";
import {
  AccessibilityInfo,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { spacing, radius } from "../../theme/spacing";
import { Text } from "./Text";

interface ProgressLineProps {
  /** Progress from 0 to 1. Values are clamped. */
  value: number;
  /** Spoken description, e.g. "Steps: 84% of your 10,000 goal". */
  label: string;
  /** Visible caption under the bar. */
  caption?: string;
  /** Fill color. Defaults to the theme accent. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

const AnimatedView = Animated.createAnimatedComponent(View);

export function ProgressLine({
  value,
  label,
  caption,
  color,
  style,
}: ProgressLineProps) {
  const { colors, resolvedMode } = useTheme();

  const safeValue =
    Number.isFinite(value)
      ? Math.min(1, Math.max(0, value))
      : 0;

  const progress = useSharedValue(0);
  const shimmer = useSharedValue(0);

  const accent = color ?? colors.primary;
  const isDark = resolvedMode === "dark";

  useEffect(() => {
    let mounted = true;
    let reduceMotion = false;

    const startAnimation = async () => {
      try {
        reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        reduceMotion = false;
      }

      if (!mounted) return;

      cancelAnimation(progress);
      cancelAnimation(shimmer);

      if (reduceMotion) {
        progress.value = safeValue;
        shimmer.value = 0;
        return;
      }

      progress.value = withTiming(safeValue, {
        duration: 1150,
        easing: Easing.out(Easing.cubic),
      });

      shimmer.value = withRepeat(
        withTiming(1, {
          duration: 1900,
          easing: Easing.linear,
        }),
        -1,
        false,
      );
    };

    startAnimation();

    return () => {
      mounted = false;
      cancelAnimation(progress);
      cancelAnimation(shimmer);
    };
  }, [safeValue, progress, shimmer]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: -35 + shimmer.value * 100,
      },
    ],
    opacity: 0.15 + shimmer.value * 0.3,
  }));

  return (
    <View style={style}>
      {/* Progress track */}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(safeValue * 100),
        }}
        style={[
          styles.track,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.glassBorder,
          },
        ]}
      >
        {/* Animated progress fill */}
        <AnimatedView
          style={[
            styles.fillContainer,
            fillStyle,
          ]}
        >
          <LinearGradient
            colors={[
              accent,
              accent,
              isDark ? "#A0FFD0" : "#55C992",
            ]}
            locations={[0, 0.65, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />

          {/* Subtle luminous edge */}
          <View
            pointerEvents="none"
            style={[
              styles.topHighlight,
              {
                backgroundColor: "rgba(255,255,255,0.30)",
              },
            ]}
          />

          {/* Moving shimmer */}
          <AnimatedView
            pointerEvents="none"
            style={[
              styles.shimmer,
              shimmerStyle,
            ]}
          >
            <LinearGradient
              colors={[
                "transparent",
                "rgba(255,255,255,0.55)",
                "transparent",
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </AnimatedView>

          {/* Soft glow at the progress endpoint */}
          <View
            pointerEvents="none"
            style={[
              styles.endGlow,
              {
                backgroundColor: "#FFFFFF",
                opacity: isDark ? 0.65 : 0.38,
              },
            ]}
          />
        </AnimatedView>
      </View>

      {/* Caption */}
      {caption ? (
        <View style={styles.captionRow}>
          <Text
            variant="bodySmall"
            tone="secondary"
            style={styles.caption}
          >
            {caption}
          </Text>

          <Text
            variant="caption"
            style={[
              styles.percentage,
              { color: accent },
            ]}
          >
            {Math.round(safeValue * 100)}%
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: radius.pill,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },

  fillContainer: {
    height: "100%",
    minWidth: 0,
    borderRadius: radius.pill,
    overflow: "hidden",
    position: "relative",
  },

  topHighlight: {
    position: "absolute",
    top: 1,
    left: 3,
    right: 3,
    height: 1,
    borderRadius: radius.pill,
  },

  shimmer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "45%",
  },

  endGlow: {
    position: "absolute",
    right: 0,
    top: 2,
    bottom: 2,
    width: 3,
    borderRadius: radius.pill,
  },

  captionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },

  caption: {
    flex: 1,
  },

  percentage: {
    marginLeft: spacing.sm,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
