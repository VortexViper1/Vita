
import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/spacing";
import { typography } from "../../theme/typography";

type ButtonVariant = "primary" | "secondary" | "ghost";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  accessibilityHint,
}: ButtonProps) {
  const { colors, resolvedMode } = useTheme();

  const isInert = disabled || loading;
  const isPrimary = variant === "primary";
  const isSecondary = variant === "secondary";

  const scale = useSharedValue(1);
  const highlight = useSharedValue(0);

  useEffect(() => {
    if (isInert) {
      scale.value = withSpring(1, {
        damping: 18,
        stiffness: 220,
      });
      highlight.value = withTiming(0, { duration: 180 });
    }
  }, [isInert, scale, highlight]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const highlightStyle = useAnimatedStyle(() => ({
    opacity: highlight.value,
  }));

  const onAccent =
    resolvedMode === "dark" ? colors.background : colors.white;

  const textColor = isPrimary
    ? onAccent
    : variant === "ghost"
      ? colors.textSecondary
      : colors.text;

  const backgroundColor = isPrimary
    ? colors.primary
    : isSecondary
      ? colors.surfaceAlt
      : "transparent";

  const pressedBackgroundColor = isPrimary
    ? colors.greenStrong
    : isSecondary
      ? colors.surfaceMuted
      : colors.surfaceAlt;

  const handlePressIn = () => {
    if (isInert) return;

    scale.value = withSpring(0.965, {
      damping: 15,
      stiffness: 280,
      mass: 0.55,
    });

    highlight.value = withTiming(1, { duration: 140 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, {
      damping: 13,
      stiffness: 240,
      mass: 0.65,
    });

    highlight.value = withTiming(0, { duration: 220 });
  };

  return (
    <Animated.View
      entering={FadeInDown.duration(350).springify().damping(18)}
      style={[styles.animatedContainer, animatedStyle]}
    >
      <AnimatedPressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isInert}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{
          disabled: isInert,
          busy: loading,
        }}
        style={({ pressed }: { pressed: boolean }) => [
          styles.base,
          {
            backgroundColor: pressed
              ? pressedBackgroundColor
              : backgroundColor,
            borderColor: isPrimary
              ? "transparent"
              : colors.glassBorder,
          },
          isSecondary && styles.secondaryBorder,
          variant === "ghost" && styles.ghost,
          isInert && styles.inert,
        ]}
      >
        {isPrimary ? (
          <LinearGradient
            colors={[
              colors.mint ?? colors.primary,
              colors.primary,
              colors.greenStrong,
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {isPrimary ? (
          <View
            pointerEvents="none"
            style={styles.topHighlight}
          >
            <LinearGradient
              colors={[
                "rgba(255,255,255,0.22)",
                "rgba(255,255,255,0.00)",
              ]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.pressHighlight,
            highlightStyle,
          ]}
        />

        {loading ? (
          <ActivityIndicator
            size="small"
            color={textColor}
            accessibilityLabel="Loading"
          />
        ) : null}

        <Text
          style={[
            typography.heading3,
            styles.label,
            { color: textColor },
          ]}
          numberOfLines={2}
          adjustsFontSizeToFit
        >
          {label}
        </Text>

        {isPrimary && !loading ? (
          <View style={styles.actionIndicator}>
            <View
              style={[
                styles.actionDot,
                { backgroundColor: textColor },
              ]}
            />
          </View>
        ) : null}
      </AnimatedPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animatedContainer: {
    width: "100%",
  },
  base: {
    minHeight: 56,
    minWidth: 48,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    overflow: "hidden",
  },
  secondaryBorder: {
    borderWidth: 1,
  },
  ghost: {
    borderColor: "transparent",
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
    zIndex: 2,
  },
  topHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "55%",
  },
  pressHighlight: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.pill,
  },
  actionIndicator: {
    width: 19,
    height: 19,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: spacing.xs,
  },
  actionDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    opacity: 0.9,
  },
  inert: {
    opacity: 0.48,
  },
});
