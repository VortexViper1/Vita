
import React, { useEffect } from "react";
import {
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type { Href } from "expo-router";

import { useTheme } from "../../theme/ThemeProvider";
import {
  borderWidth,
  radius,
  spacing,
} from "../../theme/spacing";
import { Text } from "../ui/Text";
import type { NavItem } from "./navItems";

interface NavRowProps {
  item: NavItem;
  active: boolean;
  onPress: (route: Href) => void;
}

const AnimatedView = Animated.createAnimatedComponent(View);

export function NavRow({
  item,
  active,
  onPress,
}: NavRowProps) {
  const { colors } = useTheme();

  const scale = useSharedValue(1);
  const activeProgress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    activeProgress.value = withSpring(active ? 1 : 0, {
      damping: 18,
      stiffness: 180,
    });
  }, [active, activeProgress]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: 0.94 + activeProgress.value * 0.06,
      },
    ],
  }));

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: activeProgress.value,
    transform: [
      {
        scaleY: 0.4 + activeProgress.value * 0.6,
      },
    ],
  }));

  return (
    <Pressable
      onPress={() => onPress(item.route)}
      onPressIn={() => {
        scale.value = withSpring(0.97, {
          damping: 15,
          stiffness: 260,
        });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, {
          damping: 14,
          stiffness: 220,
        });
      }}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed
            ? colors.surfaceMuted
            : active
              ? colors.glassGradientStart
              : "transparent",
          borderColor: active
            ? colors.glassBorder
            : "transparent",
        },
      ]}
    >
      <AnimatedView
        style={[
          styles.indicator,
          { backgroundColor: colors.primary },
          indicatorStyle,
        ]}
      />

      <Animated.View style={[styles.icon, iconStyle]}>
        <View
          style={[
            styles.iconInner,
            {
              backgroundColor: active
                ? colors.primary
                : colors.surfaceAlt,
            },
          ]}
        >
          <Ionicons
            name={item.icon}
            size={19}
            color={
              active
                ? colors.background
                : colors.textSecondary
            }
          />
        </View>
      </Animated.View>

      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        tone={active ? "primary" : "secondary"}
        style={[
          styles.label,
          {
            fontWeight: active ? "700" : "500",
          },
        ]}
      >
        {item.label}
      </Text>

      {active ? (
        <Ionicons
          name="chevron-forward"
          size={15}
          color={colors.primary}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    overflow: "hidden",
  },

  indicator: {
    position: "absolute",
    left: 0,
    top: 11,
    bottom: 11,
    width: 3,
    borderTopRightRadius: radius.pill,
    borderBottomRightRadius: radius.pill,
  },

  icon: {
    width: 34,
    height: 34,
    marginRight: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },

  iconInner: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },

  label: {
    flex: 1,
  },
});
