
import React, { useEffect } from "react";
import {
  DimensionValue,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/spacing";
import { Button } from "./Button";
import { Text } from "./Text";

interface SkeletonProps {
  width: DimensionValue;
  height: number;
  style?: StyleProp<ViewStyle>;
}

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

/** A quietly pulsing placeholder block with a moving light sweep. */
export function Skeleton({ width, height, style }: SkeletonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const shimmer = useSharedValue(0);
  const pulse = useSharedValue(0.72);

  useEffect(() => {
    if (reduceMotion) {
      shimmer.value = 0;
      pulse.value = 0.85;
      return;
    }

    shimmer.value = withRepeat(
      withTiming(1, {
        duration: 1450,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      false,
    );

    pulse.value = withRepeat(
      withTiming(1, {
        duration: 1100,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );

    return () => {
      cancelAnimation(shimmer);
      cancelAnimation(pulse);
    };
  }, [reduceMotion, shimmer, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: -150 + shimmer.value * 300,
      },
    ],
    opacity: reduceMotion ? 0 : 0.65,
  }));

  return (
    <Animated.View
      accessible={false}
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceMuted,
        },
        pulseStyle,
        style,
      ]}
    >
      {!reduceMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.shimmer, shimmerStyle]}
        >
          <LinearGradient
            colors={[
              "transparent",
              colors.glassHighlight ?? "rgba(255,255,255,0.12)",
              "transparent",
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Full-screen loading placeholder shaped like a typical detail screen. */
export function LoadingState() {
  const reduceMotion = useReducedMotion();

  return (
    <View
      accessible
      accessibilityLabel="Loading"
      accessibilityState={{ busy: true }}
      style={styles.loading}
    >
      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(40).duration(450)
        }
      >
        <Skeleton width={96} height={12} />
      </Animated.View>

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(100).duration(480)
        }
        style={styles.gap}
      >
        <Skeleton width={180} height={34} />
      </Animated.View>

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(160).duration(480)
        }
        style={styles.gap}
      >
        <Skeleton width="70%" height={12} />
      </Animated.View>

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(220).duration(500)
        }
        style={styles.gapLarge}
      >
        <Skeleton width="100%" height={4} />
      </Animated.View>

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(300).duration(550)
        }
        style={styles.gapSection}
      >
        <Skeleton width="100%" height={120} />
      </Animated.View>
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.duration(500).springify()
      }
      style={styles.state}
    >
      <View style={styles.errorIconWrap}>
        <View
          style={[
            styles.errorIcon,
            { backgroundColor: colors.red + "16" },
          ]}
        >
          <Text
            style={[
              styles.errorSymbol,
              { color: colors.red },
            ]}
          >
            !
          </Text>
        </View>

        <View
          style={[
            styles.errorAccent,
            { backgroundColor: colors.red },
          ]}
        />
      </View>

      <Text variant="heading3" accessibilityRole="header">
        Couldn't load your data
      </Text>

      <Text tone="secondary" style={styles.errorCopy}>
        Something didn't go as planned. Please try again.
      </Text>

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(120).duration(450)
        }
        style={styles.errorAction}
      >
        <Button
          label="Try again"
          variant="secondary"
          onPress={onRetry}
        />
      </Animated.View>
    </Animated.View>
  );
}

/** Shown when no data source is connected for a screen yet. */
export function UnavailableState({
  description,
}: {
  description: string;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.duration(480).springify()
      }
      style={styles.state}
    >
      <View style={styles.unavailableHeading}>
        <View
          style={[
            styles.unavailableIndicator,
            { backgroundColor: colors.green },
          ]}
        />
        <Text variant="label" tone="accent">
          Coming soon
        </Text>
      </View>

      <Text
        tone="secondary"
        style={styles.unavailableCopy}
      >
        {description}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loading: {
    width: "100%",
  },
  skeleton: {
    overflow: "hidden",
    position: "relative",
  },
  shimmer: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 110,
    left: 0,
  },
  gap: {
    marginTop: spacing.md,
  },
  gapLarge: {
    marginTop: spacing.xl,
  },
  gapSection: {
    marginTop: spacing.section,
  },
  state: {
    width: "100%",
  },
  errorIconWrap: {
    alignSelf: "flex-start",
    marginBottom: spacing.md,
    position: "relative",
  },
  errorIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  errorSymbol: {
    fontSize: 25,
    fontWeight: "800",
  },
  errorAccent: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    right: -2,
    top: -2,
  },
  errorCopy: {
    marginTop: spacing.xs,
  },
  errorAction: {
    marginTop: spacing.lg,
  },
  unavailableHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  unavailableIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  unavailableCopy: {
    marginTop: spacing.sm,
    maxWidth: 520,
  },
});
