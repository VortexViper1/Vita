
import React, { type ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  FadeOutUp,
  LinearTransition,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { spacing } from "../../theme/spacing";
import { typography } from "../../theme/typography";

interface FieldGroupProps {
  label: string;
  /** One message for the whole group (e.g. a date made of three inputs). */
  error?: string;
  children: ReactNode;
}

/**
 * Premium animated field group.
 *
 * - Smooth entrance
 * - Refined label hierarchy
 * - Animated validation feedback
 * - Existing children and validation behavior preserved
 */
export function FieldGroup({
  label,
  error,
  children,
}: FieldGroupProps) {
  const { colors } = useTheme();

  return (
    <Animated.View
      entering={FadeInDown.duration(380)
        .springify()
        .damping(19)}
      layout={LinearTransition.duration(220)}
      style={styles.group}
    >
      <Text
        style={[
          typography.bodySmall,
          styles.label,
          { color: colors.inkSoft },
        ]}
      >
        {label}
      </Text>

      <View style={styles.controls}>
        {children}
      </View>

      {error ? (
        <Animated.View
          key={`error-${error}`}
          entering={FadeInDown.duration(240)
            .springify()
            .damping(18)}
          exiting={FadeOutUp.duration(160)}
          style={styles.errorContainer}
        >
          <View
            style={[
              styles.errorIndicator,
              { backgroundColor: colors.red },
            ]}
          />

          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              typography.bodySmall,
              styles.errorText,
              { color: colors.red },
            ]}
          >
            {error}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.sm,
  },

  label: {
    fontWeight: "600",
    letterSpacing: 0.15,
  },

  controls: {
    width: "100%",
  },

  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },

  errorIndicator: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },

  errorText: {
    flex: 1,
    fontWeight: "500",
  },
});
