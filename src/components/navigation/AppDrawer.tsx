
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { usePathname } from "expo-router";
import type { Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTransitionNavigate } from "./Transitionprovider";
import { useTheme } from "../../theme/ThemeProvider";
import {
  borderWidth,
  layout,
  radius,
  spacing,
} from "../../theme/spacing";
import { Text } from "../ui/Text";
import { NavRow } from "./NavRow";

import {
  isNavItemActive,
  navSections,
  overviewItem,
  settingsItem,
  toPathname,
} from "./navItems";

export type { NavItem } from "./navItems";

export {
  advancedItems,
  coreItems,
  overviewItem,
  settingsItem,
} from "./navItems";

interface AppDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const ANIMATION_MS = 280;
const NAVIGATE_CLOSE_DELAY_MS = ANIMATION_MS + 30;

export default function AppDrawer({
  visible,
  onClose,
}: AppDrawerProps) {
  const { colors, resolvedMode } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const go = useTransitionNavigate();

  const dark = resolvedMode === "dark";
  const drawerWidth = Math.min(width * 0.86, 360);

  const progress = useRef(new Animated.Value(0)).current;
  const navigateTimeout =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isMounted, setIsMounted] = useState(visible);

  // Keep the modal mounted until the closing animation finishes.
  useEffect(() => {
    if (visible) {
      setIsMounted(true);
    }

    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: ANIMATION_MS,
      easing: visible
        ? Easing.out(Easing.cubic)
        : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !visible) {
        setIsMounted(false);
      }
    });

    return () => animation.stop();
  }, [visible, progress]);

  // Clean up pending navigation.
  useEffect(() => {
    return () => {
      if (navigateTimeout.current) {
        clearTimeout(navigateTimeout.current);
      }
    };
  }, []);

  const navigate = useCallback(
    (route: Href) => {
      onClose();

      if (toPathname(route) === pathname) {
        return;
      }

      if (navigateTimeout.current) {
        clearTimeout(navigateTimeout.current);
      }

      navigateTimeout.current = setTimeout(() => {
        navigateTimeout.current = null;
        go(route);
      }, NAVIGATE_CLOSE_DELAY_MS);
    },
    [onClose, pathname, go],
  );

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-drawerWidth, 0],
  });

  const backdropOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const contentOpacity = progress.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [0.65, 0.9, 1],
  });

  const contentTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [12, 0],
  });

  return (
    <Modal
      visible={isMounted}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View
        style={styles.modal}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        {/* Backdrop */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,
            {
              backgroundColor: colors.scrim,
              opacity: backdropOpacity,
            },
          ]}
        />

        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />

        {/* Drawer surface */}
        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              backgroundColor: colors.backgroundRaised,
              borderColor: colors.glassBorder,
              paddingTop: insets.top + spacing.lg,
              paddingBottom: insets.bottom + spacing.lg,
              transform: [{ translateX }],
            },
          ]}
        >
          {/* Ambient lighting */}
          <LinearGradient
            pointerEvents="none"
            colors={[
              colors.glowTop,
              dark ? "rgba(69,240,172,0.035)" : "rgba(19,166,107,0.025)",
              "transparent",
            ]}
            locations={[0, 0.45, 1]}
            style={styles.glow}
          />

          <LinearGradient
            pointerEvents="none"
            colors={[
              colors.glassHighlight,
              "transparent",
            ]}
            style={styles.topHighlight}
          />

          <Animated.View
            style={[
              styles.content,
              {
                opacity: contentOpacity,
                transform: [{ translateY: contentTranslateY }],
              },
            ]}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.brandRow}>
                <View
                  style={[
                    styles.brandMark,
                    {
                      backgroundColor: colors.surfaceAlt,
                      borderColor: colors.glassBorder,
                    },
                  ]}
                >
                  <Image
                    source={require("../../../assets/images/anthrop.png")}
                    style={styles.brandLogo}
                    resizeMode="contain"
                  />
                </View>

                <View style={styles.brandCopy}>
                  <Text variant="heading2">Anthrop</Text>

                  <Text
                    variant="label"
                    tone="muted"
                    style={styles.tagline}
                  >
                    A daily record
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.closeButton,
                  {
                    backgroundColor: pressed
                      ? colors.surfaceAlt
                      : colors.glassFill,
                    borderColor: colors.glassBorder,
                    transform: [{ scale: pressed ? 0.92 : 1 }],
                  },
                ]}
              >
                <Ionicons
                  name="close"
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>

            <View
              style={[
                styles.headerDivider,
                { backgroundColor: colors.glassBorder },
              ]}
            />

            {/* Navigation */}
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <NavRow
                item={overviewItem}
                active={isNavItemActive(overviewItem, pathname)}
                onPress={navigate}
              />

              {navSections.map((section) => (
                <View key={section.title} style={styles.group}>
                  <Text
                    variant="label"
                    tone="muted"
                    accessibilityRole="header"
                    style={styles.groupTitle}
                  >
                    {section.title}
                  </Text>

                  {section.items.map((item) => (
                    <NavRow
                      key={item.label}
                      item={item}
                      active={isNavItemActive(item, pathname)}
                      onPress={navigate}
                    />
                  ))}
                </View>
              ))}
            </ScrollView>

            {/* Settings */}
            <View
              style={[
                styles.bottom,
                { borderTopColor: colors.glassBorder },
              ]}
            >
              <NavRow
                item={settingsItem}
                active={isNavItemActive(settingsItem, pathname)}
                onPress={navigate}
              />
            </View>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: {
    flex: 1,
    flexDirection: "row",
  },

  backdrop: {
    ...StyleSheet.absoluteFill,
  },

  drawer: {
    flexShrink: 0,
    borderWidth: borderWidth.thin,
    borderLeftWidth: 0,
    borderTopRightRadius: radius.card,
    borderBottomRightRadius: radius.card,
    paddingHorizontal: spacing.lg,
    overflow: "hidden",
    elevation: 24,
    shadowColor: "#000000",
    shadowOffset: { width: 8, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
  },

  content: {
    flex: 1,
    minHeight: 0,
  },

  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },

  topHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
    paddingLeft: spacing.xs,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    flex: 1,
  },

  brandMark: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: borderWidth.thin,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },

  brandLogo: {
    width: "100%",
    height: "100%",
  },

  brandCopy: {
    flex: 1,
  },

  tagline: {
    marginTop: 3,
  },

  closeButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },

  headerDivider: {
    height: StyleSheet.hairlineWidth,
    marginBottom: spacing.xl,
  },

  scroll: {
    flex: 1,
  },

  scrollContent: {
    paddingBottom: spacing.lg,
  },

  group: {
    marginTop: spacing.xl,
  },

  groupTitle: {
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },

  bottom: {
    borderTopWidth: borderWidth.hairline,
    paddingTop: spacing.md,
  },
});
