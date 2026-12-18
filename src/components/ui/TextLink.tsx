
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { typography } from "../../theme/typography";

interface TextLinkProps {
  /** Plain lead-in, e.g. "New here?" */
  prompt: string;
  /** The tappable part, e.g. "Create an account" */
  actionLabel: string;
  onPress: () => void;
}

const PRESS_SPRING = {
  damping: 16,
  stiffness: 260,
  mass: 0.65,
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function TextLink({
  prompt,
  actionLabel,
  onPress,
}: TextLinkProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const pressed = useSharedValue(0);

  useEffect(() => {
    return () => cancelAnimation(pressed);
  }, [pressed]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 1 - pressed.value * 0.2,
    transform: [
      {
        scale: 1 - pressed.value * 0.025,
      },
    ],
  }));

  const handlePressIn = () => {
    if (reduceMotion) return;

    pressed.value = withSpring(1, PRESS_SPRING);
  };

  const handlePressOut = () => {
    if (reduceMotion) return;

    pressed.value = withSpring(0, PRESS_SPRING);
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel={`${prompt} ${actionLabel}`}
      style={[styles.link, animatedStyle]}
    >
      <Text
        style={[
          typography.body,
          styles.text,
          { color: colors.inkSoft },
        ]}
      >
        {prompt}{" "}
        <Text
          style={[
            styles.action,
            { color: colors.green },
          ]}
        >
          {actionLabel}
        </Text>
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  link: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  text: {
    textAlign: "center",
  },
  action: {
    fontWeight: "700",
  },
});
