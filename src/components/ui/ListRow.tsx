
import React from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useTheme } from "../../theme/ThemeProvider";
import { borderWidth, spacing } from "../../theme/spacing";
import { Text } from "./Text";

type IconName = keyof typeof Ionicons.glyphMap;

const ROW_MIN_HEIGHT = 56;
const ICON_SIZE = 20;

interface ListRowProps {
  label: string;
  description?: string;
  /** Secondary text aligned to the trailing edge. */
  value?: string;
  icon?: IconName;
  /** Makes the row pressable. Shows a chevron unless it is an option. */
  onPress?: () => void;
  /**
   * Passing a boolean turns the row into a single-choice option: it is
   * announced as a radio button and shows a checkmark when selected.
   */
  selected?: boolean;
  /** Blocks presses without changing the row's layout. */
  disabled?: boolean;
  /** Omits the divider under the final row of a group. */
  last?: boolean;
}

/**
 * A refined, accessible list row for settings, selections and navigation.
 * Uses spacing and dividers rather than nested card surfaces.
 */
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

  const isOption = selected !== undefined;
  const isPressable = onPress !== undefined;
  const isDisabled = disabled && isPressable;

  const leading = icon ? (
    <View
      style={styles.iconSlot}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons
        name={icon}
        size={ICON_SIZE}
        color={selected ? colors.primary : colors.textMuted}
      />
    </View>
  ) : null;

  let trailing: React.ReactNode = null;

  if (isOption && selected) {
    trailing = (
      <View
        style={styles.trailingIcon}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
      </View>
    );
  } else if (value) {
    trailing = (
      <Text
        variant="bodySmall"
        tone="muted"
        style={styles.value}
      >
        {value}
      </Text>
    );
  } else if (isPressable && !isOption) {
    trailing = (
      <View
        style={styles.trailingIcon}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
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
      {leading}

      <View style={styles.copy}>
        <Text
          variant="bodyMedium"
          tone={isOption && !selected ? "secondary" : "primary"}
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

      {trailing}
    </>
  );

  const rowStyle = [
    styles.row,
    {
      borderBottomColor: colors.border,
      borderBottomWidth: last ? 0 : borderWidth.hairline,
    },
  ];

  const accessibilityLabel = [label, description, value]
    .filter(Boolean)
    .join(", ");

  if (!isPressable) {
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        accessibilityState={isOption ? { checked: selected } : undefined}
        accessibilityRole={isOption ? "radio" : undefined}
        style={rowStyle}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole={isOption ? "radio" : "button"}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={
        isOption
          ? { checked: selected, disabled: isDisabled }
          : { disabled: isDisabled }
      }
      style={({ pressed }) => [
        ...rowStyle,
        pressed && !isDisabled
          ? { backgroundColor: colors.surfaceAlt }
          : null,
        isDisabled ? styles.disabled : null,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW_MIN_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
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
    textAlign: "right",
  },
  trailingIcon: {
    minWidth: 24,
    marginLeft: spacing.md,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.45,
  },
});
