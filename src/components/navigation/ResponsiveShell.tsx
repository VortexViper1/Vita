
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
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

const TABLET_ITEMS: NavItem[] = [
  overviewItem,
  ...navSections.flatMap((section) => section.items),
].filter((item) => item.highlight !== false);

const PHONE_ITEMS: NavItem[] = [
  overviewItem,
  coreItems.find((item) => item.label === "Activity"),
  dailyItems.find((item) => item.label === "Sleep"),
  coreItems.find((item) => item.label === "Nutrition"),
].filter((item): item is NavItem => item !== undefined);

interface ResponsiveShellProps {
  children: React.ReactNode;
}

export function ResponsiveShell({
  children,
}: ResponsiveShellProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const go = useTransitionNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const isDesktop = width >= DESKTOP_MIN_WIDTH;
  const isTablet =
    width >= TABLET_MIN_WIDTH &&
    width < DESKTOP_MIN_WIDTH;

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
      <View
        style={[
          styles.shell,
          { backgroundColor: colors.background },
        ]}
      >
        <DesktopRail
          pathname={pathname}
          onNavigate={navigate}
        />

        <View style={styles.desktopContent}>
          <View style={styles.desktopColumn}>
            {children}
          </View>
        </View>
      </View>
    );
  }

  if (isTablet) {
    return (
      <View
        style={[
          styles.shell,
          { backgroundColor: colors.background },
        ]}
      >
        <TabletRail
          pathname={pathname}
          isMenuOpen={drawerOpen}
          onOpenMenu={() => setDrawerOpen(true)}
          onNavigate={navigate}
        />

        <View style={styles.tabletContent}>
          {children}
        </View>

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
// PHONE SHELL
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

  const reserved =
    NAV_BUTTON_SIZE +
    NAV_PADDING * 2 +
    NAV_BOTTOM_GAP * 2 +
    insets.bottom;

  return (
    <View
      style={[
        styles.flex,
        { backgroundColor: colors.background },
      ]}
    >
      <View
        style={[
          styles.flex,
          { paddingBottom: reserved },
        ]}
      >
        {children}
      </View>

      <View
        pointerEvents="box-none"
        style={[
          styles.navWrap,
          { bottom: insets.bottom + NAV_BOTTOM_GAP },
        ]}
      >
        <FloatingGlassNav
          items={PHONE_ITEMS}
          pathname={pathname}
          drawerOpen={drawerOpen}
          onNavigate={onNavigate}
          onOpenMenu={onOpenMenu}
        />
      </View>

      <AppDrawer
        visible={drawerOpen}
        onClose={onCloseMenu}
      />
    </View>
  );
}

// ========================================
// FLOATING GLASS NAVIGATION
// ========================================

interface FloatingGlassNavProps {
  items: NavItem[];
  pathname: string;
  drawerOpen: boolean;
  onNavigate: (route: Href) => void;
  onOpenMenu: () => void;
}

function FloatingGlassNav({
  items,
  pathname,
  drawerOpen,
  onNavigate,
  onOpenMenu,
}: FloatingGlassNavProps) {
  const { colors, resolvedMode } = useTheme();
  const dark = resolvedMode === "dark";

  const total = items.length + 1;

  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  const edge = borderWidth.thin;
  const slotW =
    width > 0
      ? (width - NAV_PADDING * 2 - edge * 2) / total
      : 0;

  const indW =
    slotW > 0
      ? Math.min(slotW - 4, 64)
      : 0;

  const routeIndex = items.findIndex((item) =>
    isNavItemActive(item, pathname),
  );

  const activeIndex = drawerOpen
    ? items.length
    : routeIndex;

  const shownIndex = hover ?? activeIndex;

  const x = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const shown = useRef(new Animated.Value(0)).current;

  const placed = useRef(false);
  const dragging = useRef(false);
  const hoverRef = useRef<number | null>(null);
  const pillLeft = useRef(0);

  const posFor = (
    index: number,
    itemWidth = slotW,
    indicatorWidth = indW,
  ) =>
    index * itemWidth +
    (itemWidth - indicatorWidth) / 2;

  const commit = useCallback(
    (index: number) => {
      if (index < items.length) {
        onNavigate(items[index].route);
      } else {
        onOpenMenu();
      }
    },
    [items, onNavigate, onOpenMenu],
  );

  const latest = useRef({
    slotW,
    indW,
    total,
    activeIndex,
    commit,
  });

  latest.current = {
    slotW,
    indW,
    total,
    activeIndex,
    commit,
  };

  useEffect(() => {
    if (slotW <= 0) return;

    if (!placed.current) {
      placed.current = true;
      x.setValue(posFor(Math.max(activeIndex, 0)));
      shown.setValue(activeIndex >= 0 ? 1 : 0);
      return;
    }

    if (dragging.current) return;

    if (activeIndex >= 0) {
      Animated.parallel([
        Animated.spring(x, {
          toValue: posFor(activeIndex),
          friction: 9,
          tension: 90,
          useNativeDriver: true,
        }),
        Animated.timing(shown, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.timing(shown, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, slotW]);

  const setHoverIndex = (index: number | null) => {
    if (hoverRef.current !== index) {
      hoverRef.current = index;
      setHover(index);
    }
  };

  const indexAt = (pageX: number) => {
    const { slotW: itemWidth, total: count } =
      latest.current;

    if (itemWidth <= 0 || count <= 0) return 0;

    const local =
      pageX -
      pillLeft.current -
      edge -
      NAV_PADDING;

    return Math.min(
      count - 1,
      Math.max(0, Math.floor(local / itemWidth)),
    );
  };

  const settle = (target: number) => {
    const { slotW: itemWidth, indW: indicatorWidth } =
      latest.current;

    const safeTarget = Math.max(0, target);

    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        friction: 8,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.spring(x, {
        toValue: posFor(
          safeTarget,
          itemWidth,
          indicatorWidth,
        ),
        friction: 9,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.timing(shown, {
        toValue: target >= 0 ? 1 : 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () =>
        latest.current.slotW > 0,

      onMoveShouldSetPanResponder: () =>
        latest.current.slotW > 0,

      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (event) => {
        const { pageX, locationX } = event.nativeEvent;

        pillLeft.current = pageX - locationX;
        dragging.current = true;

        const index = indexAt(pageX);
        setHoverIndex(index);

        const {
          slotW: itemWidth,
          indW: indicatorWidth,
        } = latest.current;

        Animated.parallel([
          Animated.spring(x, {
            toValue: posFor(
              index,
              itemWidth,
              indicatorWidth,
            ),
            friction: 9,
            tension: 130,
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 1.12,
            friction: 7,
            tension: 120,
            useNativeDriver: true,
          }),
          Animated.timing(shown, {
            toValue: 1,
            duration: 100,
            useNativeDriver: true,
          }),
        ]).start();
      },

      onPanResponderMove: (_event, gesture) => {
        const {
          slotW: itemWidth,
          indW: indicatorWidth,
          total: count,
        } = latest.current;

        if (itemWidth <= 0) return;

        const local =
          gesture.moveX -
          pillLeft.current -
          edge -
          NAV_PADDING;

        const max = Math.max(
          0,
          itemWidth * count - indicatorWidth,
        );

        x.setValue(
          Math.min(
            max,
            Math.max(0, local - indicatorWidth / 2),
          ),
        );

        setHoverIndex(indexAt(gesture.moveX));
      },

      onPanResponderRelease: () => {
        const target =
          hoverRef.current ??
          latest.current.activeIndex;

        dragging.current = false;
        setHoverIndex(null);
        settle(target);

        if (target >= 0) {
          latest.current.commit(target);
        }
      },

      onPanResponderTerminate: () => {
        dragging.current = false;
        setHoverIndex(null);
        settle(latest.current.activeIndex);
      },
    }),
  ).current;

  return (
    <View
      style={[
        styles.navShadow,
        { shadowOpacity: dark ? 0.45 : 0.16 },
      ]}
    >
      <View
        style={[
          styles.navPill,
          { borderColor: colors.glassBorder },
        ]}
        onLayout={(event) =>
          setWidth(event.nativeEvent.layout.width)
        }
        accessibilityRole="tablist"
        {...panResponder.panHandlers}
      >
        <BlurView
          intensity={55}
          tint={dark ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />

        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.glassFillStrong },
          ]}
        />

        {slotW > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glass,
              {
                width: indW,
                opacity: shown,
                backgroundColor: dark
                  ? "rgba(255,255,255,0.16)"
                  : "rgba(255,255,255,0.82)",
                borderColor: dark
                  ? "rgba(255,255,255,0.24)"
                  : "rgba(255,255,255,0.95)",
                transform: [
                  { translateX: x },
                  { scale },
                ],
              },
            ]}
          />
        ) : null}

        <View
          style={styles.navRow}
          pointerEvents="none"
        >
          {items.map((item, index) => (
            <NavSlot
              key={item.label}
              icon={item.icon}
              label={item.label}
              active={shownIndex === index}
              selected={activeIndex === index}
              onAccessibilityTap={() => commit(index)}
            />
          ))}

          <NavSlot
            icon="ellipsis-horizontal"
            label="More"
            active={shownIndex === items.length}
            selected={drawerOpen}
            onAccessibilityTap={() =>
              commit(items.length)
            }
          />
        </View>
      </View>
    </View>
  );
}

// ========================================
// NAVIGATION SLOT
// ========================================

interface NavSlotProps {
  icon: NavItem["icon"] | "ellipsis-horizontal";
  label: string;
  active: boolean;
  selected: boolean;
  onAccessibilityTap: () => void;
}

function NavSlot({
  icon,
  label,
  active,
  selected,
  onAccessibilityTap,
}: NavSlotProps) {
  const { colors } = useTheme();

  return (
    <View
      style={styles.slot}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onAccessibilityTap={onAccessibilityTap}
    >
      <Ionicons
        name={icon}
        size={22}
        color={
          active
            ? colors.primary
            : colors.textMuted
        }
      />
    </View>
  );
}

// ========================================
// DESKTOP RAIL
// ========================================

interface DesktopRailProps {
  pathname: string;
  onNavigate: (route: Href) => void;
}

function DesktopRail({
  pathname,
  onNavigate,
}: DesktopRailProps) {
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
          <Text variant="heading2">Anthrop</Text>
          <Text
            variant="label"
            tone="muted"
            style={styles.tagline}
          >
            A daily record
          </Text>
        </View>

        <NavRow
          item={overviewItem}
          active={isNavItemActive(
            overviewItem,
            pathname,
          )}
          onPress={onNavigate}
        />

        {navSections.map((section) => (
          <View
            key={section.title}
            style={styles.group}
          >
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
                active={isNavItemActive(
                  item,
                  pathname,
                )}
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
          active={isNavItemActive(
            settingsItem,
            pathname,
          )}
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
          pressed && {
            backgroundColor: colors.surfaceMuted,
          },
        ]}
      >
        <Ionicons
          name="menu-outline"
          size={24}
          color={colors.text}
        />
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
            active={isNavItemActive(
              item,
              pathname,
            )}
            onPress={onNavigate}
          />
        ))}
      </ScrollView>

      <RailIconButton
        item={settingsItem}
        active={isNavItemActive(
          settingsItem,
          pathname,
        )}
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

function RailIconButton({
  item,
  active,
  onPress,
}: RailIconButtonProps) {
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
        color={
          active
            ? colors.background
            : colors.textSecondary
        }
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
    marginTop: 3,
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

  navShadow: {
    width: "88%",
    maxWidth: NAV_MAX_WIDTH,
    borderRadius: radius.pill,
    elevation: 8,
    shadowColor: "#000000",
    shadowRadius: 18,
    shadowOffset: {
      width: 0,
      height: 8,
    },
  },

  navPill: {
    padding: NAV_PADDING,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    overflow: "hidden",
  },

  navRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  slot: {
    flex: 1,
    height: NAV_BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  glass: {
    position: "absolute",
    top: NAV_PADDING,
    left: NAV_PADDING,
    height: NAV_BUTTON_SIZE,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
