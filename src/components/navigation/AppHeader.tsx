
import React from "react";
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import {
  borderWidth,
  layout,
  radius,
  spacing,
} from "../../theme/spacing";
import { Text } from "../ui/Text";
import { TABLET_MIN_WIDTH } from "./ResponsiveShell";

interface AppHeaderProps {
  title?: string;
  subtitle?: string;
  onMenuPress: () => void;
  onProfilePress?: () => void;
  profileInitial?: string;
}

function HeaderButton({
  onPress,
  accessibilityLabel,
  children,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
}) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.91, {
          damping: 14,
          stiffness: 280,
        });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, {
          damping: 13,
          stiffness: 220,
        });
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={animatedStyle}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export default function AppHeader({
  title,
  subtitle,
  onMenuPress,
  onProfilePress,
  profileInitial = "G",
}: AppHeaderProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();

  const showMenuButton = width < TABLET_MIN_WIDTH;

  return (
    <View style={styles.container}>
      {showMenuButton ? (
        <HeaderButton
          onPress={onMenuPress}
          accessibilityLabel="Open menu"
        >
          <View
            style={[
              styles.glassButton,
              {
                backgroundColor: colors.glassFill,
                borderColor: colors.glassBorder,
              },
            ]}
          >
            <Ionicons
              name="menu-outline"
              size={22}
              color={colors.text}
            />
          </View>
        </HeaderButton>
      ) : (
        <View style={styles.slot} />
      )}

      <View style={styles.center}>
        {title ? (
          <Text
            variant="heading3"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            accessibilityRole="header"
          >
            {title}
          </Text>
        ) : null}

        {subtitle ? (
          <Text
            variant="label"
            tone="muted"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={styles.subtitle}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {onProfilePress ? (
        <HeaderButton
          onPress={onProfilePress}
          accessibilityLabel="Account"
        >
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: colors.primary,
                borderColor: colors.glassBorder,
              },
            ]}
          >
            <Text
              variant="bodySmall"
              style={[
                styles.avatarText,
                { color: colors.background },
              ]}
            >
              {profileInitial}
            </Text>
          </View>
        </HeaderButton>
      ) : (
        <View style={styles.slot} />
      )}
    </View>
  );
}

const SLOT_SIZE = layout.minTouchTarget;

const styles = StyleSheet.create({
  container: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  slot: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  glassButton: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },

  center: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: spacing.sm,
  },

  subtitle: {
    marginTop: 3,
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontWeight: "700",
  },
});
