
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/spacing";
import { typography } from "../../theme/typography";

const ACTION_SPRING = {
  damping: 16,
  stiffness: 240,
  mass: 0.7,
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function SectionHeader({
  title,
  action,
  onActionPress,
}: {
  title: string;
  /** Text shown on the right, e.g. "See all". */
  action?: string;
  /**
   * Makes the action tappable. Without it the action renders as plain,
   * muted text, so nothing looks tappable that isn't.
   */
  onActionPress?: () => void;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const actionScale = useSharedValue(1);
  const arrowOffset = useSharedValue(0);

  useEffect(() => {
    return () => {
      cancelAnimation(actionScale);
      cancelAnimation(arrowOffset);
    };
  }, [actionScale, arrowOffset]);

  const actionAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: actionScale.value }],
  }));

  const arrowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: arrowOffset.value }],
  }));

  const handlePressIn = () => {
    if (reduceMotion) return;

    actionScale.value = withSpring(0.95, ACTION_SPRING);
    arrowOffset.value = withSpring(3, ACTION_SPRING);
  };

  const handlePressOut = () => {
    if (reduceMotion) return;

    actionScale.value = withSpring(1, ACTION_SPRING);
    arrowOffset.value = withSpring(0, ACTION_SPRING);
  };

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.duration(450).springify()
      }
      style={styles.container}
    >
      <View style={styles.titleContainer}>
        <Text
          accessibilityRole="header"
          style={[typography.heading3, { color: colors.ink }]}
        >
          {title}
        </Text>
      </View>

      {action ? (
        onActionPress ? (
          <AnimatedPressable
            onPress={onActionPress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`${action}, ${title}`}
            style={[styles.action, actionAnimatedStyle]}
          >
            <Text
              style={[
                typography.bodySmall,
                styles.actionText,
                { color: colors.green },
              ]}
            >
              {action}
            </Text>

            <Animated.Text
              style={[
                typography.bodySmall,
                styles.arrow,
                { color: colors.green },
                arrowAnimatedStyle,
              ]}
            >
              →
            </Animated.Text>
          </AnimatedPressable>
        ) : (
          <Text
            style={[
              typography.bodySmall,
              { color: colors.inkSoft },
            ]}
          >
            {action}
          </Text>
        )
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  titleContainer: {
    flex: 1,
  },
  action: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingLeft: spacing.sm,
  },
  actionText: {
    fontWeight: "600",
  },
  arrow: {
    fontWeight: "700",
  },
});
