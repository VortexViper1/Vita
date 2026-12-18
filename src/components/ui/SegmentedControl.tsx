
import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeIn,
  FadeOut,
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

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentOption<T>>;
  /** `null` means nothing is selected yet. */
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

interface SegmentItemProps {
  label: string;
  selected: boolean;
  selectedBackground: string;
  selectedText: string;
  idleText: string;
  onPress: () => void;
  reduceMotion: boolean;
}

const PRESS_SPRING = {
  damping: 18,
  stiffness: 260,
  mass: 0.65,
};

function SegmentItem({
  label,
  selected,
  selectedBackground,
  selectedText,
  idleText,
  onPress,
  reduceMotion,
}: SegmentItemProps) {
  const selection = useSharedValue(selected ? 1 : 0);
  const press = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      selection.value = selected ? 1 : 0;
      return;
    }

    selection.value = withSpring(selected ? 1 : 0, {
      damping: 20,
      stiffness: 220,
      mass: 0.7,
    });
  }, [selected, selection, reduceMotion]);

  useEffect(() => {
    return () => {
      cancelAnimation(selection);
      cancelAnimation(press);
    };
  }, [selection, press]);

  const backgroundStyle = useAnimatedStyle(() => ({
    opacity: selection.value,
    transform: [
      {
        scale: 0.96 + selection.value * 0.04,
      },
    ],
  }));

  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      selection.value,
      [0, 1],
      [idleText, selectedText],
    ),
  }));

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: press.value }],
  }));

  const handlePressIn = () => {
    if (reduceMotion) return;
    press.value = withSpring(0.97, PRESS_SPRING);
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    press.value = withSpring(1, PRESS_SPRING);
  };

  return (
    <Animated.View style={[styles.segmentWrapper, pressStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{
          checked: selected,
          selected,
        }}
        style={styles.segment}
      >
        {selected ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(180)}
            exiting={reduceMotion ? undefined : FadeOut.duration(140)}
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.selectedBackground,
              { backgroundColor: selectedBackground },
              backgroundStyle,
            ]}
          />
        ) : null}

        <Animated.Text
          numberOfLines={1}
          style={[
            typography.body,
            styles.label,
            textStyle,
            { fontWeight: selected ? "600" : "400" },
          ]}
        >
          {label}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Neutral by design: the accent color is reserved for primary actions and
 * positive states, so choosing an option doesn't compete with "Continue".
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { colors, resolvedMode } = useTheme();
  const reduceMotion = useReducedMotion();
  const isDark = resolvedMode === "dark";

  const trackBackground = isDark
    ? colors.surfaceAlt
    : colors.surfaceMuted;

  const selectedBackground = isDark
    ? colors.surfaceMuted
    : colors.white;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        { backgroundColor: trackBackground },
      ]}
    >
      {options.map((option) => (
        <SegmentItem
          key={option.value}
          label={option.label}
          selected={option.value === value}
          selectedBackground={selectedBackground}
          selectedText={colors.ink}
          idleText={colors.inkSoft}
          onPress={() => onChange(option.value)}
          reduceMotion={reduceMotion}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    padding: 3,
    borderRadius: radius.pill,
    gap: 2,
  },
  segmentWrapper: {
    flex: 1,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: spacing.xs,
  },
  selectedBackground: {
    borderRadius: radius.pill,
  },
  label: {
    textAlign: "center",
    zIndex: 1,
  },
});
