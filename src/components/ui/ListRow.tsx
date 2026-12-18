
import React, { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  FadeIn,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../../theme/ThemeProvider";
import { borderWidth, spacing } from "../../theme/spacing";
import { Text } from "./Text";

type IconName = keyof typeof Ionicons.glyphMap;

const ROW_MIN_HEIGHT = 56;
const ICON_SIZE = 20;
const PRESS_SPRING = {
  mass: 0.6,
  stiffness: 280,
  damping: 20,
};

const AnimatedPressable =
  Animated.createAnimatedComponent(Pressable);

interface ListRowProps {
  label: string;
  description?: string;
  value?: string;
  icon?: IconName;
  onPress?: () => void;
  selected?: boolean;
  disabled?: boolean;
  last?: boolean;
}

export function ListRow({
  label,
  description,
  value,
  icon,
  onPress,
  selected,
  disabled = false,
  last = false,
}: ListRowProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const isOption = selected !== undefined;
  const isPressable = onPress !== undefined;
  const isDisabled = disabled && isPressable;
  const isSelected = selected === true;

  const scale = useSharedValue(1);
  const highlight = useSharedValue(0);

  useEffect(() => {
    if (isDisabled || reduceMotion) {
      cancelAnimation(scale);
      cancelAnimation(highlight);
      scale.value = 1;
      highlight.value = 0;
    }
  }, [isDisabled, reduceMotion, scale, highlight]);

  useEffect(
    () => () => {
      cancelAnimation(scale);
      cancelAnimation(highlight);
    },
    [scale, highlight]
  );

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const highlightStyle = useAnimatedStyle(() => ({
    opacity: highlight.value,
  }));

  const handlePressIn = () => {
    if (isDisabled) return;

    if (reduceMotion) return;

    highlight.value = withTiming(1, { duration: 100 });
    scale.value = withSpring(0.985, PRESS_SPRING);
  };

  const handlePressOut = () => {
    if (reduceMotion) return;

    highlight.value = withTiming(0, { duration: 220 });
    scale.value = withSpring(1, PRESS_SPRING);
  };

  const decorative = {
    accessibilityElementsHidden: true,
    importantForAccessibility: "no-hide-descendants" as const,
  };

  let trailing: React.ReactNode = null;

  if (isSelected) {
    trailing = (
      <Animated.View
        entering={FadeIn.duration(220)}
        style={styles.trailingIcon}
        {...decorative}
      >
        <Ionicons
          name="checkmark-circle"
          size={21}
          color={colors.primary}
        />
      </Animated.View>
    );
  } else if (value) {
    trailing = (
      <Text
        variant="bodySmall"
        tone="muted"
        style={styles.value}
        numberOfLines={1}
      >
        {value}
      </Text>
    );
  } else if (isOption) {
    trailing = <View style={styles.trailingIcon} />;
  } else if (isPressable) {
    trailing = (
      <View style={styles.trailingIcon} {...decorative}>
        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.textMuted}
        />
      </View>
    );
  }

  const content = (
    <>
      {icon ? (
        <View style={styles.iconSlot} {...decorative}>
          <Ionicons
            name={icon}
            size={ICON_SIZE}
            color={
              isSelected
                ? colors.primary
                : colors.textMuted
            }
          />
        </View>
      ) : null}

      <View style={styles.copy}>
        <Text
          variant="bodyMedium"
          tone={isOption && !isSelected ? "secondary" : "primary"}
          style={styles.label}
        >
          {label}
        </Text>

        {description ? (
          <Text
            variant="bodySmall"
            tone="secondary"
            style={styles.description}
          >
            {description}
          </Text>
        ) : null}
      </View>

      <LayoutAnimationConfig skipEntering>
        {trailing}
      </LayoutAnimationConfig>
    </>
  );

  const rowStyle = [
    styles.row,
    {
      borderBottomColor: colors.border,
      borderBottomWidth: last ? 0 : borderWidth.hairline,
    },
  ];

  const accessibilityLabel = [
    label,
    description,
    value,
  ]
    .filter(Boolean)
    .join(", ");

  if (!isPressable) {
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        accessibilityState={
          isOption ? { checked: isSelected } : undefined
        }
        accessibilityRole={isOption ? "radio" : undefined}
        style={rowStyle}
      >
        {content}
      </View>
    );
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      accessibilityRole={isOption ? "radio" : "button"}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={
        isOption
          ? { checked: isSelected, disabled: isDisabled }
          : { disabled: isDisabled }
      }
      style={[
        rowStyle,
        scaleStyle,
        isDisabled && styles.disabled,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pressHighlight,
          { backgroundColor: colors.surfaceAlt },
          highlightStyle,
        ]}
      />
      {content}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW_MIN_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
    overflow: "hidden",
  },

  iconSlot: {
    width: 28,
    marginRight: spacing.md,
    alignItems: "flex-start",
    justifyContent: "center",
  },

  copy: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },

  label: {
    flexShrink: 1,
  },

  description: {
    marginTop: 3,
    flexShrink: 1,
  },

  value: {
    marginLeft: spacing.md,
    flexShrink: 1,
    maxWidth: "45%",
    textAlign: "right",
  },

  trailingIcon: {
    minWidth: 24,
    marginLeft: spacing.md,
    alignItems: "flex-end",
    justifyContent: "center",
  },

  pressHighlight: {
    ...StyleSheet.absoluteFill,
  },

  disabled: {
    opacity: 0.45,
  },
});
