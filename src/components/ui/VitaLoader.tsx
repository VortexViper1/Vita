
import React, { useEffect } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { spacing } from "../../theme/spacing";
import { useTheme } from "../../theme/ThemeProvider";
import { RotatingVitaRing } from "./RotatingVitaRing";
import { Text } from "./Text";

const BOX = 200;

function useReveal(delay: number) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }

    progress.value = withDelay(
      delay,
      withSpring(1, {
        damping: 18,
        stiffness: 100,
        mass: 0.8,
      }),
    );

    return () => cancelAnimation(progress);
  }, [progress, delay, reduceMotion]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * 16 },
      { scale: 0.96 + progress.value * 0.04 },
    ],
  }));
}

/** Vīta brand loader: rotating activity rings, animated wordmark and tagline. */
export function VitaLoader() {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const word = useReveal(550);
  const tag = useReveal(800);

  const halo = useSharedValue(0);
  const ringReveal = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      halo.value = 0;
      ringReveal.value = 1;
      return;
    }

    ringReveal.value = withSpring(1, {
      damping: 15,
      stiffness: 85,
      mass: 0.9,
    });

    halo.value = withDelay(
      250,
      withRepeatSafe(),
    );

    return () => {
      cancelAnimation(halo);
      cancelAnimation(ringReveal);
    };
  }, [halo, ringReveal, reduceMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringReveal.value,
    transform: [
      { scale: 0.82 + ringReveal.value * 0.18 },
    ],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.08 + halo.value * 0.12,
    transform: [
      { scale: 0.94 + halo.value * 0.12 },
    ],
  }));

  const boxSize = Math.min(BOX, Math.max(140, width - 64));

  return (
    <View
      style={styles.center}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Vīta"
      accessibilityState={{ busy: true }}
    >
      <View
        style={[
          styles.box,
          {
            width: boxSize,
            height: boxSize,
            marginBottom: spacing.xl,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.halo,
            {
              backgroundColor: colors.green,
              width: boxSize * 0.78,
              height: boxSize * 0.78,
              borderRadius: boxSize,
            },
            haloStyle,
          ]}
        />

        <Animated.View style={[styles.ring, ringStyle]}>
          <RotatingVitaRing size={boxSize} />
        </Animated.View>
      </View>

      <Animated.View style={word}>
        <Text
          variant="display"
          style={[
            styles.word,
            { color: colors.ink },
          ]}
        >
          Vīta
        </Text>
      </Animated.View>

      <Animated.View style={tag}>
        <Text variant="label" tone="muted">
          A DAILY RECORD
        </Text>
      </Animated.View>
    </View>
  );
}

function withRepeatSafe() {
  return withRepeatAnimation();
}

function withRepeatAnimation() {
  return withTiming(1, {
    duration: 1800,
    easing: Easing.inOut(Easing.sin),
  });
}

export default VitaLoader;

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  box: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  ring: {
    alignItems: "center",
    justifyContent: "center",
  },
  halo: {
    position: "absolute",
  },
  word: {
    letterSpacing: 3,
    marginBottom: spacing.xs,
    fontWeight: "700",
  },
});
