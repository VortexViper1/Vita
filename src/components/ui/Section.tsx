
import React, { useEffect } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  ViewProps,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/spacing";
import { Text } from "./Text";

interface SectionAction {
  label: string;
  onPress: () => void;
}

interface SectionProps extends ViewProps {
  title: string;
  description?: string;
  /** A tappable link on the trailing edge, e.g. "Details". */
  action?: SectionAction;
}

const ACTION_SPRING = {
  damping: 16,
  stiffness: 220,
  mass: 0.7,
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Section({
  title,
  description,
  action,
  children,
  style,
  ...props
}: SectionProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const actionScale = useSharedValue(1);
  const accentProgress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      accentProgress.value = 1;
      return;
    }

    accentProgress.value = withTiming(1, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });

    return () => cancelAnimation(accentProgress);
  }, [accentProgress, reduceMotion]);

  useEffect(() => {
    return () => cancelAnimation(actionScale);
  }, [actionScale]);

  const accentStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: accentProgress.value }],
    opacity: 0.25 + accentProgress.value * 0.75,
  }));

  const actionStyle = useAnimatedStyle(() => ({
    transform: [{ scale: actionScale.value }],
  }));

  const handleActionPressIn = () => {
    if (reduceMotion) return;
    actionScale.value = withSpring(0.94, ACTION_SPRING);
  };

  const handleActionPressOut = () => {
    if (reduceMotion) return;
    actionScale.value = withSpring(1, ACTION_SPRING);
  };

  return (
    <Animated.View
      {...props}
      style={[styles.section, style]}
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.duration(480).springify()
      }
    >
      <View style={styles.header}>
        <View style={styles.headingGroup}>
          <Text
            variant="heading3"
            accessibilityRole="header"
            style={styles.title}
          >
            {title}
          </Text>

          <Animated.View
            pointerEvents="none"
            style={[
              styles.accentTrack,
              { backgroundColor: colors.green },
              accentStyle,
            ]}
          />
        </View>

        {action ? (
          <AnimatedPressable
            onPress={action.onPress}
            onPressIn={handleActionPressIn}
            onPressOut={handleActionPressOut}
            accessibilityRole="button"
            accessibilityLabel={`${action.label}, ${title}`}
            hitSlop={6}
            style={[styles.action, actionStyle]}
          >
            <Text
              variant="bodySmall"
              tone="accent"
              style={styles.actionText}
            >
              {action.label}
            </Text>

            <Text
              variant="bodySmall"
              tone="accent"
              style={styles.actionArrow}
            >
              →
            </Text>
          </AnimatedPressable>
        ) : null}
      </View>

      {description ? (
        <Animated.View
          entering={
            reduceMotion
              ? undefined
              : FadeInDown.delay(100).duration(400)
          }
        >
          <Text
            variant="bodySmall"
            tone="secondary"
            style={styles.description}
          >
            {description}
          </Text>
        </Animated.View>
      ) : null}

      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInDown.delay(140).duration(500)
        }
        style={styles.body}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: spacing.section,
  },
  header: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: spacing.sm,
  },
  headingGroup: {
    flex: 1,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  title: {
    flex: 1,
  },
  accentTrack: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 34,
    height: 2,
    borderRadius: 2,
    transformOrigin: "left",
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
    paddingLeft: spacing.sm,
  },
  actionText: {
    fontWeight: "700",
  },
  actionArrow: {
    fontWeight: "700",
  },
  description: {
    marginTop: spacing.sm,
  },
  body: {
    marginTop: spacing.md,
  },
});
