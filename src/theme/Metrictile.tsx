
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { radius, spacing } from "../theme/spacing";
import { useTheme } from "../theme/ThemeProvider";
import { typography } from "../theme/typography";

type Props = {
  label: string;
  value: string | number | null | undefined;
  unit?: string;
  accent?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MetricTile({
  label,
  value,
  unit,
  accent,
  icon,
  children,
  onPress,
}: Props) {
  const { colors, resolvedMode } = useTheme();

  const tint = accent ?? colors.primary;
  const display =
    value === null || value === undefined ? "--" : String(value);

  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.975, {
      damping: 16,
      stiffness: 240,
      mass: 0.7,
    });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, {
      damping: 13,
      stiffness: 190,
      mass: 0.7,
    });
  };

  const isDark = resolvedMode === "dark";

  return (
    <AnimatedPressable
      entering={FadeInUp.duration(550).springify().damping(18)}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}, ${display}${unit ? ` ${unit}` : ""}`}
      style={[
        styles.tile,
        animatedStyle,
        {
          backgroundColor: colors.glassFillStrong,
          borderColor: colors.glassBorder,
          shadowColor: tint,
        },
      ]}
    >
      {/* Glass background */}
      <LinearGradient
        colors={[
          colors.glassGradientStart,
          colors.glassGradientEnd,
          colors.surface,
        ]}
        locations={[0, 0.48, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient glow */}
      <View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            backgroundColor: tint,
            opacity: isDark ? 0.12 : 0.075,
          },
        ]}
      />

      {/* Top glass reflection */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          colors.glassHighlight,
          "transparent",
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.reflection}
      />

      {/* Fine border highlight */}
      <View
        pointerEvents="none"
        style={[
          styles.innerBorder,
          { borderColor: colors.glassHighlight },
        ]}
      />

      <View style={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View
            style={[
              styles.iconContainer,
              {
                backgroundColor: `${tint}18`,
                borderColor: `${tint}35`,
              },
            ]}
          >
            {icon}
          </View>

          <Text
            numberOfLines={1}
            style={[
              typography.label,
              styles.label,
              { color: tint },
            ]}
          >
            {label}
          </Text>

          {onPress ? (
            <View style={styles.arrow}>
              <Text style={{ color: colors.textMuted, fontSize: 16 }}>
                ↗
              </Text>
            </View>
          ) : null}
        </View>

        {/* Chart / custom content slot */}
        <View style={styles.body}>
          {children}
        </View>

        {/* Metric value */}
        <View style={styles.valueRow}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              typography.metric,
              styles.value,
              { color: colors.text },
            ]}
          >
            {display}
          </Text>

          {unit ? (
            <Text
              numberOfLines={1}
              style={[
                typography.bodySmall,
                styles.unit,
                { color: colors.textMuted },
              ]}
            >
              {unit}
            </Text>
          ) : null}
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    aspectRatio: 1,
    borderRadius: radius.card,
    padding: spacing.lg,
    justifyContent: "space-between",
    overflow: "hidden",
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.13,
        shadowRadius: 22,
      },
      android: {
        elevation: 5,
      },
    }),
  },

  content: {
    flex: 1,
    justifyContent: "space-between",
    zIndex: 2,
  },

  glow: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 100,
    top: -75,
    right: -55,
  },

  reflection: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "55%",
    opacity: 0.55,
  },

  innerBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card,
    borderWidth: 1,
    opacity: 0.22,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 3,
    minHeight: 32,
  },

  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },

  label: {
    flex: 1,
    fontSize: 10,
    letterSpacing: 1.05,
  },

  arrow: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },

  body: {
    flex: 1,
    justifyContent: "center",
    alignItems: "stretch",
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },

  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "nowrap",
  },

  value: {
    flexShrink: 1,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1.3,
  },

  unit: {
    marginLeft: spacing.xs,
    marginBottom: 2,
    fontSize: 11,
    fontWeight: "500",
  },
});
