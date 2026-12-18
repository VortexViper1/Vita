import { useRouter } from "expo-router";
import Animated, {
  Easing,
  FadeInDown,
  FadeInRight,
  FadeInUp,
  LinearTransition,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { OnboardingScreen } from "../../src/components/onboarding/OnboardingScreen";
import { Button } from "../../src/components/ui/Button";
import { useTheme } from "../../src/theme/ThemeProvider";
import { borderWidth, radius, spacing } from "../../src/theme/spacing";
import { typography } from "../../src/theme/typography";

type ConnectionStatus = "idle" | "unavailable";

const CURRENT_STEP = 3;

const PLATFORM_LABEL = Platform.OS === "ios" ? "Apple Health" : "Health Connect";
const PLATFORM_DESCRIPTION =
  Platform.OS === "ios"
    ? "Sync steps, sleep, heart rate, and workouts from Apple Health."
    : "Sync steps, sleep, heart rate, and workouts from Health Connect.";

export default function PermissionsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const reduceMotion = Boolean(useReducedMotion());

  const [status, setStatus] = useState<ConnectionStatus>("idle");

  const isUnavailable = status === "unavailable";
  const statusLabel = isUnavailable ? "Not available yet" : "Not connected";

  // Ambient status pulse: communicates the current state without implying
  // that a permission request or health-data connection has succeeded.
  const pulse = useSharedValue(0);
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.68 + pulse.value * 0.32,
    transform: [{ scale: 1 + pulse.value * 0.48 }],
  }));

  useEffect(() => {
    pulse.value = 0;
    if (!reduceMotion && !isUnavailable) {
      pulse.value = withRepeat(
        withTiming(1, {
          duration: 1250,
          easing: Easing.inOut(Easing.sin),
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        true,
      );
    }
  }, [isUnavailable, pulse, reduceMotion]);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleConnect = useCallback(() => {
    // Health Connect / HealthKit integration is not wired up yet.
    // Intentionally not requesting or simulating a real permission grant.
    setStatus("unavailable");
  }, []);

  const handleContinue = useCallback(() => {
    router.replace("/");
  }, [router]);

  return (
    <OnboardingScreen
      step={CURRENT_STEP}
      title="Connect your health data"
      subtitle="Grant access to see real metrics. You can connect this later from settings if you skip for now."
      onBack={handleBack}
      footer={
        isUnavailable ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInUp.duration(360)}
            layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
          >
            <Button label="Continue" onPress={handleContinue} />
          </Animated.View>
        ) : (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInUp.delay(100).duration(420)}
            layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
          >
            <Button
              label={`Connect ${PLATFORM_LABEL}`}
              onPress={handleConnect}
            />
            <Button
              label="Skip for now"
              onPress={handleContinue}
            />
          </Animated.View>
        )
      }
    >
      <Animated.View
        entering={reduceMotion ? undefined : FadeInUp.duration(650).springify().damping(19)}
        layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
        style={[
          styles.source,
          {
            borderTopColor: colors.line,
            borderBottomColor: colors.line,
          },
        ]}
      >
        <Animated.View
          entering={reduceMotion ? undefined : ZoomIn.delay(120).duration(520).springify().damping(14)}
          style={[
            styles.platformIcon,
            { backgroundColor: colors.surfaceMuted },
          ]}
        >
          <Ionicons
            name={Platform.OS === "ios" ? "heart" : "fitness"}
            size={24}
            color={colors.primary}
          />
        </Animated.View>

        <Animated.Text
          entering={reduceMotion ? undefined : FadeInRight.delay(170).duration(460)}
          style={[typography.heading2, { color: colors.ink }]}
        >
          {PLATFORM_LABEL}
        </Animated.Text>

        <Animated.Text
          entering={reduceMotion ? undefined : FadeInUp.delay(230).duration(460)}
          style={[typography.body, { color: colors.inkSoft }]}
        >
          {PLATFORM_DESCRIPTION}
        </Animated.Text>

        <Animated.View
          key={statusLabel}
          entering={reduceMotion ? undefined : FadeInDown.duration(360).springify().damping(18)}
          layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
          accessible
          accessibilityLabel={`Status: ${statusLabel}`}
          style={[
            styles.statusRow,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.line },
          ]}
        >
          <View style={styles.statusIndicator}>
            <Animated.View
              style={[
                styles.statusPulse,
                {
                  backgroundColor: isUnavailable ? colors.amber : colors.inkMuted,
                },
                pulseStyle,
              ]}
            />
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isUnavailable ? colors.amber : colors.inkMuted,
                },
              ]}
            />
          </View>
          <Text style={[typography.bodySmall, { color: colors.inkSoft }]}>
            {statusLabel}
          </Text>
        </Animated.View>

        {isUnavailable ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInUp.duration(420).springify().damping(19)}
            layout={reduceMotion ? undefined : LinearTransition.springify().damping(20)}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.notice}
          >
            <View
              style={[
                styles.noticeIcon,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={17}
                color={colors.amber}
              />
            </View>
            <Text style={[typography.bodySmall, styles.noticeText, { color: colors.inkSoft }]}>
              {PLATFORM_LABEL} integration is coming in a future update. You can
              continue without it for now.
            </Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </OnboardingScreen>
  );
}

const styles = StyleSheet.create({
  source: {
    borderTopWidth: borderWidth.hairline,
    borderBottomWidth: borderWidth.hairline,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
  },
  platformIcon: {
    width: 58,
    height: 58,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xs,
    borderWidth: borderWidth.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 42,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statusPulse: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: radius.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  noticeIcon: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeText: {
    flex: 1,
    lineHeight: 19,
  },
});
