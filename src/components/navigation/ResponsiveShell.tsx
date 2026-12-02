import React, { useCallback, useState } from "react";

import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { usePathname } from "expo-router";
import type { Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTransitionNavigate } from "./Transitionprovider";
import { useTheme } from "../../theme/ThemeProvider";
import { borderWidth, radius, spacing } from "../../theme/spacing";
import { Text } from "../ui/Text";
import AppDrawer from "./AppDrawer";
import { NavRow } from "./NavRow";

import {
  coreItems,
  dailyItems,
  isNavItemActive,
  navSections,
  overviewItem,
  settingsItem,
  type NavItem,
} from "./navItems";

export const TABLET_MIN_WIDTH = 700;
export const DESKTOP_MIN_WIDTH = 1100;

const DESKTOP_RAIL_WIDTH = 250;
const TABLET_RAIL_WIDTH = 72;
const CONTENT_MAX_WIDTH = 1400;
const RAIL_BUTTON_SIZE = 48;

const NAV_BUTTON_SIZE = 48;
const NAV_PADDING = 8;
const NAV_BOTTOM_GAP = 12;
const NAV_MAX_WIDTH = 380;

/**
 * Icon-only rail destinations.
 * Items that should only be reached through the drawer are excluded.
 */
const TABLET_ITEMS: NavItem[] = [
  overviewItem,
  ...navSections.flatMap((section) => section.items),
].filter((item) => item.highlight !== false);

/** Phone floating nav: four primary destinations + "More" (opens the drawer). */
const PHONE_ITEMS: NavItem[] = [
  overviewItem,
  coreItems.find((item) => item.label === "Activity"),
  dailyItems.find((item) => item.label === "Sleep"),
  coreItems.find((item) => item.label === "Nutrition"),
].filter((item): item is NavItem => item !== undefined);

interface ResponsiveShellProps {
  children: React.ReactNode;
}

export function ResponsiveShell({ children }: ResponsiveShellProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const pathname = usePathname();

  // The transition hook must be inside the React component.
  const go = useTransitionNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const isDesktop = width >= DESKTOP_MIN_WIDTH;
  const isTablet = width >= TABLET_MIN_WIDTH && width < DESKTOP_MIN_WIDTH;

  const navigate = useCallback(
    (route: Href) => {
      if (route !== pathname) {
        go(route);
      }
    },
    [pathname, go],
  );

  if (isDesktop) {
    return (
      <View style={[styles.shell, { backgroundColor: colors.background }]}>
        <DesktopRail pathname={pathname} onNavigate={navigate} />

        <View style={styles.desktopContent}>
          <View style={styles.desktopColumn}>{children}</View>
        </View>
      </View>
    );
  }

  if (isTablet) {
    return (
      <View style={[styles.shell, { backgroundColor: colors.background }]}>
        <TabletRail
          pathname={pathname}
          isMenuOpen={drawerOpen}
          onOpenMenu={() => setDrawerOpen(true)}
          onNavigate={navigate}
        />

        <View style={styles.tabletContent}>{children}</View>

        <AppDrawer
          visible={drawerOpen}
          onClose={() => setDrawerOpen(false)}
        />
      </View>
    );
  }

  return (
    <PhoneShell
      pathname={pathname}
      drawerOpen={drawerOpen}
      onOpenMenu={() => setDrawerOpen(true)}
      onCloseMenu={() => setDrawerOpen(false)}
      onNavigate={navigate}
    >
      {children}
    </PhoneShell>
  );
}

// ========================================
// PHONE SHELL + FLOATING NAV
// ========================================

interface PhoneShellProps {
  children: React.ReactNode;
  pathname: string;
  drawerOpen: boolean;
  onOpenMenu: () => void;
  onCloseMenu: () => void;
  onNavigate: (route: Href) => void;
}

function PhoneShell({
  children,
  pathname,
  drawerOpen,
  onOpenMenu,
  onCloseMenu,
  onNavigate,
}: PhoneShellProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  // Reserve the band the floating pill sits in so content never hides behind it.
  const reserved =
    NAV_BUTTON_SIZE +
    NAV_PADDING * 2 +
    NAV_BOTTOM_GAP * 2 +
    insets.bottom;

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={[styles.flex, { paddingBottom: reserved }]}>
        {children}
      </View>

      <View
        pointerEvents="box-none"
        style={[styles.navWrap, { bottom: insets.bottom + NAV_BOTTOM_GAP }]}
      >
        <View
          style={[
            styles.navPill,
            {
              backgroundColor: colors.glassFillStrong,
              borderColor: colors.glassBorder,
            },
          ]}
        >
          {PHONE_ITEMS.map((item) => (
            <PillButton
              key={item.label}
              icon={item.icon}
              label={item.label}
              active={isNavItemActive(item, pathname)}
              onPress={() => onNavigate(item.route)}
            />
          ))}

          <PillButton
            icon="ellipsis-horizontal"
            label="More"
            active={drawerOpen}
            onPress={onOpenMenu}
          />
        </View>
      </View>

      <AppDrawer visible={drawerOpen} onClose={onCloseMenu} />
    </View>
  );
}

interface PillButtonProps {
  icon: NavItem["icon"];
  label: string;
  active: boolean;
  onPress: () => void;
}

function PillButton({ icon, label, active, onPress }: PillButtonProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.pillButton,
        {
          backgroundColor: active
            ? colors.primary
            : pressed
              ? colors.glassGradientStart
              : "transparent",
        },
      ]}
    >
      <Ionicons
        name={icon}
        size={22}
        color={active ? colors.background : colors.textMuted}
      />
    </Pressable>
  );
}

// ========================================
// DESKTOP RAIL
// ========================================

interface DesktopRailProps {
  pathname: string;
  onNavigate: (route: Href) => void;
}

function DesktopRail({ pathname, onNavigate }: DesktopRailProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.desktopRail,
        {
          borderRightColor: colors.glassBorder,
          backgroundColor: colors.backgroundRaised,
        },
      ]}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: insets.top + spacing.xxxl,
          paddingBottom: spacing.lg,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <Text variant="heading2">Vita</Text>

          <Text variant="label" tone="muted" style={styles.tagline}>
            A daily record
          </Text>
        </View>

        <NavRow
          item={overviewItem}
          active={isNavItemActive(overviewItem, pathname)}
          onPress={onNavigate}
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
                onPress={onNavigate}
              />
            ))}
          </View>
        ))}
      </ScrollView>

      <View
        style={[
          styles.railBottom,
          {
            borderTopColor: colors.line,
            paddingBottom: insets.bottom + spacing.lg,
          },
        ]}
      >
        <NavRow
          item={settingsItem}
          active={isNavItemActive(settingsItem, pathname)}
          onPress={onNavigate}
        />
      </View>
    </View>
  );
}

// ========================================
// TABLET RAIL
// ========================================

interface TabletRailProps {
  pathname: string;
  isMenuOpen: boolean;
  onOpenMenu: () => void;
  onNavigate: (route: Href) => void;
}

function TabletRail({
  pathname,
  isMenuOpen,
  onOpenMenu,
  onNavigate,
}: TabletRailProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.tabletRail,
        {
          borderRightColor: colors.glassBorder,
          backgroundColor: colors.backgroundRaised,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.lg,
        },
      ]}
    >
      <Pressable
        onPress={onOpenMenu}
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        accessibilityState={{ expanded: isMenuOpen }}
        style={({ pressed }) => [
          styles.railButton,
          pressed && { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <Ionicons name="menu-outline" size={24} color={colors.text} />
      </Pressable>

      <ScrollView
        style={styles.tabletItems}
        contentContainerStyle={styles.tabletItemsContent}
        showsVerticalScrollIndicator={false}
      >
        {TABLET_ITEMS.map((item) => (
          <RailIconButton
            key={item.label}
            item={item}
            active={isNavItemActive(item, pathname)}
            onPress={onNavigate}
          />
        ))}
      </ScrollView>

      <RailIconButton
        item={settingsItem}
        active={isNavItemActive(settingsItem, pathname)}
        onPress={onNavigate}
      />
    </View>
  );
}

// ========================================
// TABLET ICON BUTTON
// ========================================

interface RailIconButtonProps {
  item: NavItem;
  active: boolean;
  onPress: (route: Href) => void;
}

function RailIconButton({ item, active, onPress }: RailIconButtonProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={() => onPress(item.route)}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.railButton,
        {
          backgroundColor: pressed
            ? colors.surfaceMuted
            : active
              ? colors.primary
              : "transparent",
        },
      ]}
    >
      <Ionicons
        name={item.icon}
        size={22}
        color={active ? colors.background : colors.textSecondary}
      />
    </Pressable>
  );
}

// ========================================
// STYLES
// ========================================

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  shell: {
    flex: 1,
    flexDirection: "row",
  },

  desktopContent: {
    flex: 1,
    alignItems: "center",
  },

  desktopColumn: {
    flex: 1,
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
  },

  desktopRail: {
    width: DESKTOP_RAIL_WIDTH,
    flexShrink: 0,
    borderRightWidth: borderWidth.hairline,
  },

  brand: {
    marginBottom: spacing.xxxl,
    paddingHorizontal: spacing.md,
  },

  tagline: {
    marginTop: 2,
  },

  group: {
    marginTop: spacing.xl,
  },

  groupTitle: {
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
  },

  railBottom: {
    borderTopWidth: borderWidth.hairline,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },

  tabletContent: {
    flex: 1,
  },

  tabletRail: {
    width: TABLET_RAIL_WIDTH,
    flexShrink: 0,
    borderRightWidth: borderWidth.hairline,
    alignItems: "center",
  },

  tabletItems: {
    flex: 1,
    alignSelf: "stretch",
    marginVertical: spacing.lg,
  },

  tabletItemsContent: {
    alignItems: "center",
    gap: spacing.xs,
  },

  railButton: {
    width: RAIL_BUTTON_SIZE,
    height: RAIL_BUTTON_SIZE,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  navWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },

  navPill: {
    width: "88%",
    maxWidth: NAV_MAX_WIDTH,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: NAV_PADDING,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    elevation: 8,
    shadowColor: "#000000",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },

  pillButton: {
    width: NAV_BUTTON_SIZE,
    height: NAV_BUTTON_SIZE,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});