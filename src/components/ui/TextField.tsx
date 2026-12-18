
import React, { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  FadeInDown,
  FadeOutUp,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/spacing";
import { typography } from "../../theme/typography";

interface TextFieldAction {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}

interface TextFieldProps
  extends Omit<TextInputProps, "style" | "accessibilityLabel"> {
  /** Visible label, and the accessibility label of the input. */
  label: string;
  /** Hide the visible label (it is still announced by screen readers). */
  labelHidden?: boolean;
  /** Validation message. Replaces the hint while present. */
  error?: string;
  /** Red border without a message, for when a parent group shows the message. */
  invalid?: boolean;
  /** Supporting text shown below the input when there is no error. */
  hint?: string;
  /** Unit shown inside the field after the value, e.g. "cm". */
  suffix?: string;
  /** Optional text action aligned with the label (e.g. Show / Hide). */
  action?: TextFieldAction;
  inputRef?: React.Ref<TextInput>;
}

const ACTION_SPRING = {
  damping: 17,
  stiffness: 240,
  mass: 0.7,
};

export function TextField({
  label,
  labelHidden = false,
  error,
  invalid = false,
  hint,
  suffix,
  action,
  inputRef,
  onFocus,
  onBlur,
  editable = true,
  ...inputProps
}: TextFieldProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const [isFocused, setIsFocused] = useState(false);

  const focusProgress = useSharedValue(0);
  const actionScale = useSharedValue(1);
  const messageProgress = useSharedValue(0);

  const hasError = Boolean(error) || invalid;
  const hasMessage = Boolean(error || hint);

  const borderTarget = hasError ? 2 : isFocused ? 1 : 0;

  useEffect(() => {
    if (reduceMotion) {
      focusProgress.value = borderTarget;
      return;
    }

    focusProgress.value = withTiming(borderTarget, {
      duration: 220,
    });
  }, [borderTarget, focusProgress, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      messageProgress.value = hasMessage ? 1 : 0;
      return;
    }

    messageProgress.value = withTiming(hasMessage ? 1 : 0, {
      duration: 220,
    });
  }, [hasMessage, messageProgress, reduceMotion]);

  useEffect(() => {
    return () => {
      cancelAnimation(focusProgress);
      cancelAnimation(actionScale);
      cancelAnimation(messageProgress);
    };
  }, [focusProgress, actionScale, messageProgress]);

  const controlAnimatedStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      focusProgress.value,
      [0, 1, 2],
      [colors.border, colors.green, colors.red],
    ),
    transform: [
      {
        scale: reduceMotion
          ? 1
          : 1 + focusProgress.value * 0.0015,
      },
    ],
  }));

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? 0
      : focusProgress.value === 1
        ? 0.13
        : focusProgress.value === 2
          ? 0.1
          : 0,
  }));

  const actionAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: actionScale.value }],
  }));

  const handleFocus = (event: Parameters<NonNullable<TextInputProps["onFocus"]>>[0]) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: Parameters<NonNullable<TextInputProps["onBlur"]>>[0]) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const handleActionPressIn = () => {
    if (reduceMotion) return;
    actionScale.value = withSpring(0.94, ACTION_SPRING);
  };

  const handleActionPressOut = () => {
    if (reduceMotion) return;
    actionScale.value = withSpring(1, ACTION_SPRING);
  };

  return (
    <View style={styles.field}>
      {!labelHidden ? (
        <View style={styles.labelRow}>
          <Text
            style={[
              typography.bodySmall,
              styles.label,
              { color: colors.inkSoft },
            ]}
          >
            {label}
          </Text>

          {action ? (
            <Animated.View style={actionAnimatedStyle}>
              <Pressable
                onPress={action.onPress}
                onPressIn={handleActionPressIn}
                onPressOut={handleActionPressOut}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel}
                disabled={!editable}
              >
                <Text
                  style={[
                    typography.bodySmall,
                    styles.actionText,
                    { color: colors.green },
                  ]}
                >
                  {action.label}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      ) : null}

      <Animated.View
        style={[
          styles.control,
          {
            backgroundColor: colors.surface,
            borderColor: hasError
              ? colors.red
              : isFocused
                ? colors.green
                : colors.border,
          },
          controlAnimatedStyle,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.focusGlow,
            { backgroundColor: hasError ? colors.red : colors.green },
            glowAnimatedStyle,
          ]}
        />

        <TextInput
          ref={inputRef}
          {...inputProps}
          editable={editable}
          accessibilityLabel={suffix ? `${label} (${suffix})` : label}
          accessibilityState={{ disabled: !editable }}
          placeholderTextColor={colors.textMuted}
          onFocus={handleFocus}
          onBlur={handleBlur}
          selectionColor={colors.green}
          style={[
            typography.body,
            styles.input,
            {
              color: colors.ink,
              opacity: editable ? 1 : 0.55,
            },
          ]}
        />

        {suffix ? (
          <Text
            accessible={false}
            importantForAccessibility="no"
            style={[
              typography.body,
              styles.suffix,
              { color: colors.textMuted },
            ]}
          >
            {suffix}
          </Text>
        ) : null}
      </Animated.View>

      {error ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(220)}
          exiting={reduceMotion ? undefined : FadeOutUp.duration(160)}
        >
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              typography.bodySmall,
              { color: colors.red },
            ]}
          >
            {error}
          </Text>
        </Animated.View>
      ) : hint ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(220)}
        >
          <Text
            style={[
              typography.bodySmall,
              { color: colors.textMuted },
            ]}
          >
            {hint}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing.sm,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontWeight: "600",
  },
  actionText: {
    fontWeight: "600",
  },
  control: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  focusGlow: {
    ...StyleSheet.absoluteFill,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: 0,
    zIndex: 1,
  },
  suffix: {
    marginLeft: spacing.sm,
    zIndex: 1,
  },
});
