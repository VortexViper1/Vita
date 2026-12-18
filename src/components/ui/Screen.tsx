
import React, { useEffect } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  Platform,
  AccessibilityInfo,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";
import { layout, spacing, radius } from "../../theme/spacing";

interface ScreenProps {
  header?: React.ReactNode;
  overlay?: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: React.ReactNode;
}

const AnimatedView = Animated.createAnimatedComponent(View);

function AmbientBackground({
  color,
  secondaryColor,
}: {
  color: string;
  secondaryColor: string;
}) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    let mounted = true;

    const start = async () => {
      let reduceMotion = false;

      try {
        reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        // Use normal animation if preference is unavailable.
      }

      if (!mounted) return;

      if (reduceMotion) {
        pulse.value = 0.5;
        return;
      }

      pulse.value = withRepeat(
        withTiming(1, {
          duration: 6500,
          easing: Easing.inOut(Easing.sin),
        }),
        -1,
        true,
      );
    };

    start();

    return () => {
      mounted = false;
      cancelAnimation(pulse);
    };
  }, [pulse]);

  const primaryGlowStyle = useAnimatedStyle(() => ({
    opacity: 0.045 + pulse.value * 0.065,
    transform: [
      { scale: 0.92 + pulse.value * 0.12 },
      { translateY: pulse.value * 12 },
    ],
  }));

  const secondaryGlowStyle = useAnimatedStyle(() => ({
    opacity: 0.025 + (1 - pulse.value) * 0.045,
    transform: [
      { scale: 0.95 + (1 - pulse.value) * 0.1 },
    ],
  }));

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <AnimatedView
        style={[
          styles.primaryGlow,
          { backgroundColor: color },
          primaryGlowStyle,
        ]}
      />

      <AnimatedView
        style={[
          styles.secondaryGlow,
          { backgroundColor: secondaryColor },
          secondaryGlowStyle,
        ]}
      />

      <LinearGradient
        colors={[
          "transparent",
          "rgba(0,0,0,0.012)",
          "transparent",
        ]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

export function Screen({
  header,
  overlay,
  refreshing = false,
  onRefresh,
  children,
}: ScreenProps) {
  const { colors, resolvedMode } = useTheme();

  const isDark = resolvedMode === "dark";

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: colors.background },
      ]}
    >
      {/* Ambient cinematic background */}
      <AmbientBackground
        color={colors.primary}
        secondaryColor={colors.mint}
      />

      {/* Overlay / drawer */}
      {overlay}

      {/* Fixed header */}
      {header ? (
        <Animated.View
          entering={FadeIn.duration(450)}
          style={[
            styles.column,
            styles.header,
          ]}
        >
          {header}
        </Animated.View>
      ) : null}

      {/* Main scrolling area */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        bounces
        alwaysBounceVertical
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
              progressBackgroundColor={colors.surfaceAlt}
              titleColor={colors.textMuted}
            />
          ) : undefined
        }
      >
        <View style={styles.scrollCanvas}>
          {/* Top ambient illumination */}
          <View
            pointerEvents="none"
            style={[
              styles.topGlow,
              {
                backgroundColor: colors.primary,
                shadowColor: colors.primary,
                opacity: isDark ? 0.13 : 0.075,
              },
            ]}
          />

          {/* Secondary soft illumination */}
          <View
            pointerEvents="none"
            style={[
              styles.contentSecondaryGlow,
              {
                backgroundColor: colors.mint,
                opacity: isDark ? 0.055 : 0.035,
              },
            ]}
          />

          {/* Screen content */}
          <Animated.View
            entering={FadeIn.duration(550)}
            style={[
              styles.column,
              styles.content,
            ]}
          >
            {children}
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    overflow: "hidden",
  },

  scrollView: {
    flex: 1,
  },

  column: {
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
    paddingHorizontal: layout.screenPadding,
  },

  header: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    zIndex: 5,
  },

  scrollContent: {
    flexGrow: 1,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
  },

  scrollCanvas: {
    flexGrow: 1,
    position: "relative",
    overflow: "hidden",
  },

  content: {
    gap: spacing.lg,
    zIndex: 1,
  },

  primaryGlow: {
    position: "absolute",
    width: 290,
    height: 290,
    borderRadius: radius.circle,
    top: -145,
    right: -130,
  },

  secondaryGlow: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: radius.circle,
    bottom: 80,
    left: -170,
  },

  topGlow: {
    position: "absolute",
    width: 260,
    height: 210,
    top: -145,
    right: -105,
    borderRadius: radius.circle,
    shadowOpacity: 0.5,
    shadowRadius: 90,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },

  contentSecondaryGlow: {
    position: "absolute",
    width: 190,
    height: 190,
    top: 160,
    left: -145,
    borderRadius: radius.circle,
  },
});
