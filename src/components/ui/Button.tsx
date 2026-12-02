
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";

import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/spacing";
import { typography } from "../../theme/typography";

/**
 * primary   – the main action on a screen
 * secondary – a clear alternative action
 * ghost     – a low-emphasis action
 */
type ButtonVariant = "primary" | "secondary" | "ghost";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Dims the button and blocks presses. */
  disabled?: boolean;
  /** Shows a spinner and blocks presses. */
  loading?: boolean;
  /** Explains why a button is unavailable or what it will do. */
  accessibilityHint?: string;
}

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

  const onAccent =
    resolvedMode === "dark" ? colors.background : colors.white;

  const textColor =
    variant === "primary"
      ? onAccent
      : variant === "ghost"
        ? colors.textSecondary
        : colors.text;

  const backgroundColor =
    variant === "primary"
      ? colors.primary
      : variant === "secondary"
        ? colors.surfaceAlt
        : "transparent";

  const pressedBackgroundColor =
    variant === "primary"
      ? colors.greenStrong
      : variant === "secondary"
        ? colors.surfaceMuted
        : colors.surfaceAlt;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInert}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        disabled: isInert,
        busy: loading,
      }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: pressed
            ? pressedBackgroundColor
            : backgroundColor,
        },
        pressed && !isInert && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={textColor}
          accessibilityLabel="Loading"
        />
      ) : null}

      <Text
        style={[typography.heading3, styles.label, { color: textColor }]}
        numberOfLines={2}
        adjustsFontSizeToFit
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    minWidth: 48,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
  },
  pressed: {
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.5,
  },
});
