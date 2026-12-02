import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Image,
} from "react-native";
import {
  Animated,
  Easing,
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

// Re-export existing navigation items.
export type { NavItem } from "./navItems";

export {
  advancedItems,
  coreItems,
  dailyItems,
  overviewItem,
  settingsItem,
} from "./navItems";

interface AppDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const ANIMATION_MS = 240;
const NAVIGATE_CLOSE_DELAY_MS = ANIMATION_MS + 20;

export default function AppDrawer({
  visible,
  onClose,
}: AppDrawerProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const go = useTransitionNavigate();

  const drawerWidth = Math.min(width * 0.84, 360);

  const progress = useRef(new Animated.Value(0)).current;

  const navigateTimeout =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isMounted, setIsMounted] = useState(visible);

  // DRAWER ANIMATION

  useEffect(() => {
    if (visible) {
      setIsMounted(true);
    }

    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !visible) {
        setIsMounted(false);
      }
    });

    return () => {
      animation.stop();
    };
  }, [visible, progress]);

  // CLEANUP

  useEffect(() => {
    return () => {
      if (navigateTimeout.current) {
        clearTimeout(navigateTimeout.current);
      }
    };
  }, []);

  // SIDEBAR NAVIGATION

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
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,
            { backgroundColor: colors.scrim, opacity: backdropOpacity },
          ]}
        />

        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />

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
          <LinearGradient
            pointerEvents="none"
            colors={[colors.glowTop, "transparent"]}
            style={styles.glow}
          />

          {/* HEADER */}

          <View style={styles.header}>
            <View style={styles.brandRow}>
<View style={styles.header}>
  <View style={styles.brandRow}>
    <View style={styles.brandMark}>
      <Image
        source={require("../../../assets/images/ringlogo.png")}
        style={styles.brandLogo}
        resizeMode="contain"
      />
    </View>

    {/* Keep the rest of your brand row here */}
  </View>
</View>

              <View>
                <Text variant="heading2">Vita</Text>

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
              style={({ pressed }) => [
                styles.closeButton,
                {
                  backgroundColor: pressed
                    ? colors.surfaceAlt
                    : colors.glassFill,
                  borderColor: colors.glassBorder,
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

          {/* NAVIGATION ITEMS */}

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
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

          {/* SETTINGS */}

          <View
            style={[
              styles.bottom,
              { borderTopColor: colors.line },
            ]}
          >
            <NavRow
              item={settingsItem}
              active={isNavItemActive(settingsItem, pathname)}
              onPress={navigate}
            />
          </View>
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
  },

  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 220,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xl,
    paddingLeft: spacing.xs,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },

brandMark: {
  width: 42,
  height: 42,
  borderRadius: 13,
  overflow: "hidden",
  alignItems: "center",
  justifyContent: "center",
},

brandLogo: {
  width: "100%",
  height: "100%",
},

  tagline: {
    marginTop: 2,
  },

  closeButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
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
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
  },

  bottom: {
    borderTopWidth: borderWidth.hairline,
    paddingTop: spacing.sm,
  },
});