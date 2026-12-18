
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import Animated, {
  FadeInDown,
  FadeInUp,
  useReducedMotion,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";

import type { Href } from "expo-router";
import { useFocusEffect } from "expo-router";

import { supabase } from "../../src/lib/supabase";
import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import Card from "../../src/components/ui/Card";
import { ListRow } from "../../src/components/ui/ListRow";
import { Metric } from "../../src/components/ui/Metric";
import { PhotoStack, type StackItem } from "../../src/components/ui/Photostack";
import { Section } from "../../src/components/ui/Section";
import { TileGrid } from "../../src/components/ui/Tilegrid";
import { Text } from "../../src/components/ui/Text";
import { useStackSize } from "../../src/components/ui/Usestacksize";
import { RingHero, type HeroRing } from "../../src/components/ui/Ringhero";

import {
  formatDuration,
  formatNumber,
  formatVolume,
  progressOf,
} from "../../src/data/format";

import {
  useActivity,
  useBody,
  useDailyScore,
  useHydration,
  useNutrition,
  useSleep,
} from "../../src/data/hooks";

import type { Resource } from "../../src/data/resource";
import type { DailyScore } from "../../src/data/types";

import { syncGoalReminderProgress } from "../../utils/goalReminderSync";

import { useTheme } from "../../src/theme/ThemeProvider";
import {
  borderWidth,
  radius,
  spacing,
} from "../../src/theme/spacing";

// ========================================
// CONSTANTS
// ========================================

const STEP_GOAL = "10,000";
const HYDRATION_TARGET = "2.5 L";

const IMG_STEPS =
  "https://images.pexels.com/photos/260044/pexels-photo-260044.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";

const IMG_HYDRATION =
  "https://images.pexels.com/photos/10415537/pexels-photo-10415537.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";

const IMG_SLEEP =
  "https://images.pexels.com/photos/6754022/pexels-photo-6754022.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";

const IMG_WEIGHT =
  "https://images.pexels.com/photos/27810154/pexels-photo-27810154.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";

const SCORE_SEGMENTS = 10;

const SEGMENT_INDEXES = Array.from(
  { length: SCORE_SEGMENTS },
  (_, index) => index,
);

// ========================================
// HELPERS
// ========================================

function formatLongDate(): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}

function greetingFor(hour: number): string {
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function scoreNote(value: number, hour: number): string {
  if (value >= 85) return "Excellent day";
  if (value >= 70) return "You're on track";
  if (value >= 50) return "Getting there";
  if (hour < 14) return "A slow start. Plenty of day left";
  if (hour < 20) return "Still time for a short walk";
  return "Rest up. Tomorrow's a fresh start";
}

function streakText(score: DailyScore): string | undefined {
  return score.streakDays !== undefined
    ? `${score.streakDays}-day streak`
    : undefined;
}

function goalsText(score: DailyScore): string | undefined {
  return score.goalsComplete !== undefined &&
    score.goalsTotal !== undefined
    ? `${score.goalsComplete} of ${score.goalsTotal} goals complete`
    : undefined;
}

function dataOf<T>(resource: Resource<T>): T | undefined {
  return resource.status === "ready"
    ? resource.data
    : undefined;
}

function statusText(
  resource: Resource<unknown>,
): string | undefined {
  if (resource.status === "loading") return "Loading…";
  if (resource.status === "error") return "Couldn't load";
  return undefined;
}

function volumeText(ml: number): string {
  const { value, unit } = formatVolume(ml);
  return `${value} ${unit}`;
}

function refreshIfAvailable(resource: unknown) {
  if (
    resource &&
    typeof resource === "object" &&
    "refresh" in resource
  ) {
    const refresh = (resource as { refresh?: unknown }).refresh;

    if (typeof refresh === "function") {
      void refresh.call(resource);
    }
  }
}

// ========================================
// ANIMATED SECTION
// ========================================

function Reveal({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown
              .delay(delay)
              .duration(700)
              .springify()
              .damping(18)
      }
    >
      {children}
    </Animated.View>
  );
}

// ========================================
// INTERACTIVE NAVIGATION TILE
// ========================================

function NavTile({
  href,
  spoken,
  children,
}: {
  href: string;
  spoken: string;
  children: React.ReactNode;
}) {
  const go = useTransitionNavigate();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={() => go(href as Href)}
      onPressIn={() => {
        scale.value = withSpring(0.975, {
          damping: 16,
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
      accessibilityLabel={spoken}
      accessibilityHint="Opens details"
    >
      <Animated.View
        entering={
          reduceMotion
            ? undefined
            : FadeInUp.duration(460).springify().damping(20)
        }
        style={animatedStyle}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

// ========================================
// DAILY SCORE
// ========================================

function DailyScoreCard({
  score,
  hour,
}: {
  score: DailyScore;
  hour: number;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const progress = useSharedValue(0);

  const safeScore = Math.min(
    100,
    Math.max(0, score.value),
  );

  useEffect(() => {
    if (reduceMotion) {
      progress.value = safeScore;
      return;
    }

    progress.value = withSpring(safeScore, {
      damping: 22,
      stiffness: 65,
      mass: 1,
    });
  }, [safeScore, progress, reduceMotion]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

  const filled = Math.round(safeScore / 10);

  return (
    <Card style={styles.scoreCard}>
      <View style={styles.scoreHeader}>
        <View style={styles.scoreTitle}>
          <View
            style={[
              styles.chipIcon,
              {
                backgroundColor: colors.glassGradientStart,
              },
            ]}
          >
            <Ionicons
              name="fitness-outline"
              size={18}
              color={colors.primary}
            />
          </View>

          <View>
            <Text variant="heading3">
              Daily score
            </Text>
            <Text variant="caption" tone="muted">
              Your day at a glance
            </Text>
          </View>
        </View>

        {streakText(score) ? (
          <View
            style={[
              styles.statusChip,
              { backgroundColor: colors.surfaceAlt },
            ]}
          >
            <Ionicons
              name="flame"
              size={13}
              color={colors.primary}
            />

            <Text variant="caption" tone="accent">
              {streakText(score)}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.scoreRow}>
        <View style={styles.scoreValue}>
          <Text variant="display" style={{ fontVariant: ["tabular-nums"] }}>
            {formatNumber(score.value)}
          </Text>

          <Text
            tone="secondary"
            style={styles.scoreUnit}
          >
            /100
          </Text>
        </View>

        <Text
          variant="bodySmall"
          tone="secondary"
          style={styles.scoreNote}
        >
          {scoreNote(score.value, hour)}
        </Text>
      </View>

      <View
        style={[
          styles.scoreTrack,
          { backgroundColor: colors.surfaceMuted },
        ]}
      >
        <Animated.View
          style={[
            styles.scoreProgress,
            {
              backgroundColor: colors.primary,
            },
            barStyle,
          ]}
        />
      </View>

      <View style={styles.segments}>
        {SEGMENT_INDEXES.map((index) => (
          <Animated.View
            key={index}
            entering={
              reduceMotion
                ? undefined
                : FadeInUp.delay(index * 38).duration(360)
            }
            style={[
              styles.segment,
              {
                backgroundColor:
                  index < filled
                    ? colors.primary
                    : colors.surfaceMuted,
              },
            ]}
          />
        ))}
      </View>

      {goalsText(score) ? (
        <View style={styles.goalsRow}>
          <Ionicons
            name="checkmark-circle-outline"
            size={16}
            color={colors.textSecondary}
          />

          <Text variant="bodySmall" tone="secondary">
            {goalsText(score)}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

// ========================================
// MAIN SCREEN
// ========================================

export default function TodayScreen() {
  const { colors } = useTheme();
  const stackSize = useStackSize();
  const go = useTransitionNavigate();

  const [username, setUsername] = useState("Your account");
  const [loggingOut, setLoggingOut] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const reduceMotion = useReducedMotion();

  // ----------------------------------------
  // PROFILE
  // ----------------------------------------

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const { data: sessionData } =
          await supabase.auth.getSession();

        const user = sessionData.session?.user;

        if (!user || !active) return;

        setUsername(
          user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            "Your account",
        );

        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("full_name")
            .eq("id", user.id)
            .maybeSingle();

        if (!active) return;

        if (!profileError && profile?.full_name) {
          setUsername(profile.full_name);
        }
      } catch {
        // Retain fallback username.
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

  // ----------------------------------------
  // LOGOUT
  // ----------------------------------------

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setAuthError(null);

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        setAuthError(
          "Unable to log out. Please try again.",
        );
        return;
      }

      go("/(auth)/welcome");
    } catch {
      setAuthError(
        "Unable to log out. Please try again.",
      );
    } finally {
      setLoggingOut(false);
    }
  };

  // ----------------------------------------
  // HEALTH RESOURCES
  // ----------------------------------------

  const score = useDailyScore();
  const activity = useActivity();
  const hydration = useHydration();
  const nutrition = useNutrition();
  const sleep = useSleep();
  const body = useBody();

  const focusResources = useRef({
    activity,
    hydration,
    nutrition,
    sleep,
    body,
    score,
  });

  focusResources.current = {
    activity,
    hydration,
    nutrition,
    sleep,
    body,
    score,
  };

  const hasFocusedOnce = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnce.current) {
        hasFocusedOnce.current = true;
        return;
      }

      const current = focusResources.current;

      refreshIfAvailable(current.activity);
      refreshIfAvailable(current.hydration);
      refreshIfAvailable(current.nutrition);
      refreshIfAvailable(current.sleep);
      refreshIfAvailable(current.body);
      refreshIfAvailable(current.score);
    }, []),
  );

  // ----------------------------------------
  // RESOURCE STATUS
  // ----------------------------------------

  const resources: Resource<unknown>[] = [
    score,
    activity,
    hydration,
    nutrition,
    sleep,
    body,
  ];

  const hasSource = resources.some(
    (resource) => resource.status !== "unavailable",
  );

  const ready = resources.filter(
    (
      resource,
    ): resource is Extract<
      Resource<unknown>,
      { status: "ready" }
    > => resource.status === "ready",
  );

  const refreshing = ready.some(
    (resource) => resource.refreshing,
  );

  const onRefresh =
    ready.length > 0
      ? () => ready.forEach((resource) => resource.refresh())
      : undefined;

  const a = dataOf(activity);
  const h = dataOf(hydration);
  const n = dataOf(nutrition);
  const s = dataOf(sleep);
  const b = dataOf(body);

  // ----------------------------------------
  // REMINDER PROGRESS SYNC
  // ----------------------------------------

  const reminderSyncKey = useRef("");

  useEffect(() => {
    if (!a || !h || !s) return;

    const syncKey = [
      a.steps,
      a.stepGoal,
      h.intakeMl,
      h.targetMl,
      s.durationMin,
      s.targetMin ?? 480,
    ].join(":");

    if (reminderSyncKey.current === syncKey) return;

    reminderSyncKey.current = syncKey;

    void syncGoalReminderProgress({
      steps: {
        current: a.steps,
        target: a.stepGoal,
      },
      hydrationMl: {
        current: h.intakeMl,
        target: h.targetMl,
      },
      sleepMinutes: {
        current: s.durationMin,
        target: s.targetMin ?? 480,
      },
    }).catch((error) => {
      reminderSyncKey.current = "";
      console.warn(
        "Anthrop goal progress sync failed:",
        error,
      );
    });
  }, [a, h, s]);

  // ----------------------------------------
  // HERO RINGS
  // ----------------------------------------

  const rings: HeroRing[] = [];

  if (activity.status !== "unavailable") {
    rings.push({
      label: "Steps",
      value: a
        ? `${formatNumber(a.steps)} / ${formatNumber(a.stepGoal)}`
        : "—",
      color: colors.primary,
      progress: a
        ? progressOf(a.steps, a.stepGoal)
        : 0,
    });
  }

  if (hydration.status !== "unavailable") {
    rings.push({
      label: "Hydration",
      value: h ? volumeText(h.intakeMl) : "—",
      color: colors.ringStand,
      progress: h
        ? progressOf(h.intakeMl, h.targetMl)
        : 0,
    });
  }

  if (sleep.status !== "unavailable") {
    rings.push({
      label: "Sleep",
      value: s
        ? formatDuration(s.durationMin)
        : "—",
      color: colors.blue,
      progress: s
        ? progressOf(
            s.durationMin,
            s.targetMin ?? 480,
          )
        : 0,
    });
  }

  // ----------------------------------------
  // HIGHLIGHTS
  // ----------------------------------------

  const highlights = [
    a && {
      title: "Steps",
      subtitle: `${formatNumber(a.steps)} of ${formatNumber(a.stepGoal)}`,
      image: { uri: IMG_STEPS },
    },

    h && {
      title: "Hydration",
      subtitle: volumeText(h.intakeMl),
      image: { uri: IMG_HYDRATION },
    },

    s && {
      title: "Sleep",
      subtitle: formatDuration(s.durationMin),
      image: { uri: IMG_SLEEP },
    },

    b &&
      b.weightKg !== undefined && {
        title: "Weight",
        subtitle: `${formatNumber(b.weightKg, 1)} kg`,
        image: { uri: IMG_WEIGHT },
      },
  ].filter(Boolean) as StackItem[];

  const kcal = a?.activeKcal;
  const water = h ? formatVolume(h.intakeMl) : undefined;

  const firstName = username.split(" ")[0];
  const initial = (firstName[0] ?? "G").toUpperCase();
  const now = new Date();

  const glassButton = {
    backgroundColor: colors.glassFill,
    borderColor: colors.glassBorder,
  };

  // ----------------------------------------
  // RENDER
  // ----------------------------------------

  return (
    <TabScreen
      title="Today"
      subtitle="YOUR HEALTH"
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {/* BRAND HEADER */}

      <Reveal>
        <View style={styles.topBar}>
          <View
            style={[
              styles.brandPill,
              glassButton,
            ]}
            accessible
            accessibilityLabel="Anthrop"
          >
            <View style={styles.brandMark}>
              <Image
                source={require("../../assets/images/anthrop.png")}
                style={styles.brandLogo}
                resizeMode="contain"
                accessibilityLabel="Anthrop logo"
              />
            </View>

            <View>
              <Text variant="bodyMedium">
                Anthrop
              </Text>

              <Text
                variant="caption"
                tone="muted"
              >
                A daily record
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => go("/settings" as Href)}
              accessibilityRole="button"
              accessibilityLabel="Profile and settings"
              style={({ pressed }) => [
                styles.avatar,
                {
                  backgroundColor: colors.primary,
                  opacity: pressed ? 0.8 : 1,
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
                {initial}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleLogout}
              disabled={loggingOut}
              accessibilityRole="button"
              accessibilityLabel="Log out"
              style={({ pressed }) => [
                styles.iconButton,
                glassButton,
                {
                  opacity: loggingOut
                    ? 0.5
                    : pressed
                      ? 0.7
                      : 1,
                },
              ]}
            >
              <Ionicons
                name="log-out-outline"
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>
        </View>
      </Reveal>

      {/* PERSONALIZED GREETING */}

      <Reveal delay={70}>
        <View style={styles.welcomeBlock}>
          <View style={styles.dateRow}>
            <View
              style={[
                styles.dateBadge,
                glassButton,
              ]}
            >
              <Text
                variant="caption"
                style={{ color: colors.primary }}
              >
                {now.getDate()}
              </Text>
            </View>

            <Text
              variant="bodySmall"
              tone="secondary"
            >
              {formatLongDate()}
            </Text>
          </View>

          <View style={styles.greeting}>
            <Text
              variant="bodyMedium"
              tone="secondary"
            >
              {greetingFor(now.getHours())},
            </Text>

            <Text
              variant="display"
              numberOfLines={1}
              style={{ color: colors.mint }}
            >
              {firstName}
            </Text>
          </View>

          <Text
            variant="bodySmall"
            tone="secondary"
            style={styles.welcomeSubline}
          >
            Your health, one day at a time.
          </Text>
        </View>
      </Reveal>

      {authError ? (
        <Reveal>
          <View
            style={[
              styles.errorBanner,
              glassButton,
            ]}
          >
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={colors.textSecondary}
            />

            <Text
              variant="bodySmall"
              tone="secondary"
              style={styles.errorBannerText}
            >
              {authError}
            </Text>
          </View>
        </Reveal>
      ) : null}

      {hasSource ? (
        <>
          {/* QUICK ACTIONS */}

          <Reveal delay={130}>
            <View style={styles.ctaRow}>
              <Pressable
                onPress={() => go("/progress" as Href)}
                accessibilityRole="button"
                accessibilityLabel="View progress"
                style={({ pressed }) => [
                  styles.cta,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  variant="bodyMedium"
                  style={{ color: colors.background }}
                >
                  View progress
                </Text>

                <Ionicons
                  name="arrow-forward"
                  size={18}
                  color={colors.background}
                />
              </Pressable>

              <Pressable
                onPress={() => go("/activity" as Href)}
                accessibilityRole="button"
                accessibilityLabel="Open activity"
                style={({ pressed }) => [
                  styles.iconButton,
                  glassButton,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Ionicons
                  name="walk-outline"
                  size={20}
                  color={colors.text}
                />
              </Pressable>
            </View>
          </Reveal>

          {/* ACTIVITY RINGS */}

          {rings.length > 0 ? (
            <Reveal delay={190}>
              <Pressable
                onPress={() => go("/activity" as Href)}
                accessibilityRole="button"
                accessibilityHint="Opens activity details"
                style={styles.hero}
              >
                <RingHero rings={rings} />
              </Pressable>
            </Reveal>
          ) : null}

          {/* DAILY SCORE */}

          {score.status === "ready" ? (
            <Reveal delay={260}>
              <DailyScoreCard
                score={score.data}
                hour={now.getHours()}
              />
            </Reveal>
          ) : null}

          {/* HEALTH METRICS */}

          <Reveal delay={320}>
            <View style={styles.sectionIntro}>
              <View style={styles.sectionText}>
                <Text
                  variant="label"
                  tone="muted"
                >
                  YOUR HEALTH
                </Text>

                <Text variant="heading2">
                  The details
                </Text>
              </View>

              <Pressable
                onPress={() => go("/progress" as Href)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="See all progress"
                style={styles.seeAll}
              >
                <Text
                  variant="bodySmall"
                  style={{ color: colors.primary }}
                >
                  See all
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={14}
                  color={colors.primary}
                />
              </Pressable>
            </View>
          </Reveal>

          <TileGrid>
            {activity.status !== "unavailable" ? (
              <NavTile
                href="/activity"
                spoken={`Active energy: ${
                  kcal !== undefined
                    ? `${formatNumber(kcal)} kcal`
                    : "no data"
                }`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Active energy"
                  accent={colors.ringExercise}
                  icon={
                    <Ionicons
                      name="flame-outline"
                      size={16}
                      color={colors.ringExercise}
                    />
                  }
                  value={
                    kcal !== undefined
                      ? formatNumber(kcal)
                      : undefined
                  }
                  unit={kcal !== undefined ? "kcal" : undefined}
                  context={
                    statusText(activity) ??
                    (a?.activeKcalSource === "measured"
                      ? "From your health data"
                      : a?.activeKcalSource === "estimated"
                        ? "Estimated from weight and movement"
                        : "No calorie data available")
                  }
                />
              </NavTile>
            ) : null}

            {hydration.status !== "unavailable" ? (
              <NavTile
                href="/hydration"
                spoken={`Hydration: ${
                  h ? volumeText(h.intakeMl) : "no data"
                }`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Hydration"
                  accent={colors.ringStand}
                  icon={
                    <Ionicons
                      name="water-outline"
                      size={16}
                      color={colors.ringStand}
                    />
                  }
                  value={water?.value}
                  unit={water?.unit}
                  context={statusText(hydration)}
                />
              </NavTile>
            ) : null}

            {nutrition.status !== "unavailable" ? (
              <NavTile
                href="/nutrition"
                spoken={`Nutrition: ${
                  n
                    ? `${formatNumber(n.calories)} calories`
                    : "no data"
                }`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Nutrition"
                  accent={colors.amber}
                  icon={
                    <Ionicons
                      name="restaurant-outline"
                      size={16}
                      color={colors.amber}
                    />
                  }
                  value={
                    n
                      ? formatNumber(n.calories)
                      : undefined
                  }
                  unit={n ? "kcal" : undefined}
                  context={
                    n
                      ? `P ${formatNumber(n.proteinG, 1)} g · C ${formatNumber(n.carbsG, 1)} g`
                      : statusText(nutrition)
                  }
                />
              </NavTile>
            ) : null}

            {sleep.status !== "unavailable" ? (
              <NavTile
                href="/sleep"
                spoken={`Sleep: ${
                  s ? formatDuration(s.durationMin) : "no data"
                }`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Sleep"
                  accent={colors.blue}
                  icon={
                    <Ionicons
                      name="moon-outline"
                      size={16}
                      color={colors.blue}
                    />
                  }
                  value={
                    s
                      ? formatDuration(s.durationMin)
                      : undefined
                  }
                  context={
                    s?.score !== undefined
                      ? `Score ${s.score}`
                      : statusText(sleep)
                  }
                />
              </NavTile>
            ) : null}

            {body.status !== "unavailable" ? (
              <NavTile
                href="/body"
                spoken={`Weight: ${
                  b?.weightKg !== undefined
                    ? `${formatNumber(b.weightKg, 1)} kg`
                    : "no data"
                }`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Weight"
                  accent={colors.mint}
                  icon={
                    <Ionicons
                      name="scale-outline"
                      size={16}
                      color={colors.mint}
                    />
                  }
                  value={
                    b?.weightKg !== undefined
                      ? formatNumber(b.weightKg, 1)
                      : undefined
                  }
                  unit={
                    b?.weightKg !== undefined
                      ? "kg"
                      : undefined
                  }
                  context={statusText(body)}
                />
              </NavTile>
            ) : null}
          </TileGrid>

          {/* HIGHLIGHTS */}

          {highlights.length > 0 ? (
            <Reveal delay={390}>
              <Section
                title="Highlights"
                description="A few things worth checking in on."
              >
                <PhotoStack
                  items={highlights}
                  size={stackSize}
                />
              </Section>
            </Reveal>
          ) : null}
        </>
      ) : (
        <ConnectPrompt />
      )}
    </TabScreen>
  );
}

// ========================================
// CONNECT HEALTH SOURCE
// ========================================

function ConnectPrompt() {
  const stackSize = useStackSize();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <>
      <Reveal delay={120}>
        <View
          style={[
            styles.connectBadge,
            {
              backgroundColor: colors.glassFill,
              borderColor: colors.glassBorder,
            },
          ]}
        >
          <Ionicons
            name="link-outline"
            size={24}
            color={colors.primary}
          />
        </View>

        <Text
          variant="heading1"
          accessibilityRole="header"
          style={styles.headline}
        >
          Connect a health source
        </Text>

        <Text
          tone="secondary"
          style={styles.lead}
        >
          Your activity, sleep, hydration and recovery metrics
          will appear here once a supported health source is
          connected.
        </Text>
      </Reveal>

      <Reveal delay={220}>
        <View style={styles.preview}>
          <PhotoStack
            size={stackSize}
            items={[
              {
                title: "Activity",
                subtitle: "Steps & movement",
                image: { uri: IMG_STEPS },
              },
              {
                title: "Sleep",
                subtitle: "Rest & recovery",
                image: { uri: IMG_SLEEP },
              },
              {
                title: "Hydration",
                subtitle: "Daily water intake",
                image: { uri: IMG_HYDRATION },
              },
            ]}
          />
        </View>
      </Reveal>

      <Reveal delay={300}>
        <Section title="What you'll see here">
          <Card>
            <ListRow
              icon="speedometer-outline"
              label="Daily score"
              description="Your score, day streak and goals remaining"
            />

            <ListRow
              icon="footsteps-outline"
              label="Activity"
              description={`Steps toward ${STEP_GOAL}, distance and active calories`}
            />

            <ListRow
              icon="water-outline"
              label="Hydration"
              description={`Water intake against your ${HYDRATION_TARGET} target`}
            />

            <ListRow
              icon="moon-outline"
              label="Sleep"
              description="Last night's duration and Deep, REM and Light stages"
            />

            <ListRow
              icon="body-outline"
              label="Body"
              description="Weight and BMI"
              last
            />
          </Card>
        </Section>
      </Reveal>
    </>
  );
}

// ========================================
// STYLES
// ========================================

const styles = StyleSheet.create({
  topBar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },

  brandPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    shadowColor: "#10241D",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.045,
    shadowRadius: 14,
    elevation: 2,
  },

  brandMark: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },

  brandLogo: {
    width: 46,
    height: 46,
  },

  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontWeight: "700",
  },

  iconButton: {
    width: 46,
    height: 46,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },

  welcomeBlock: {
    marginTop: spacing.xxl,
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },

  dateBadge: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },

  greeting: {
    marginTop: spacing.lg,
  },

  welcomeSubline: {
    marginTop: spacing.sm,
  },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
  },

  errorBannerText: {
    flex: 1,
  },

  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xxl,
  },

  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    flex: 1,
    minHeight: 54,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    shadowColor: "#10241D",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 3,
  },

  hero: {
    marginTop: spacing.xl,
    borderRadius: radius.card + 4,
    overflow: "hidden",
  },

  scoreCard: {
    marginTop: spacing.xl,
    gap: spacing.lg,
    overflow: "hidden",
    borderRadius: radius.card + 4,
    shadowColor: "#10241D",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.055,
    shadowRadius: 18,
    elevation: 2,
  },

  scoreHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },

  scoreTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },

  chipIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },

  scoreRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.md,
  },

  scoreValue: {
    flexDirection: "row",
    alignItems: "baseline",
  },

  scoreUnit: {
    marginLeft: spacing.xs,
  },

  scoreNote: {
    flexShrink: 1,
    textAlign: "right",
    paddingBottom: 6,
  },

  scoreTrack: {
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },

  scoreProgress: {
    height: "100%",
    borderRadius: radius.pill,
  },

  segments: {
    flexDirection: "row",
    gap: spacing.xs,
  },

  segment: {
    flex: 1,
    height: 6,
    borderRadius: radius.pill,
  },

  goalsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },

  sectionIntro: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },

  sectionText: {
    gap: spacing.xs,
  },

  seeAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingBottom: 4,
  },

  connectBadge: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xl,
  },

  headline: {
    marginTop: spacing.xl,
  },

  lead: {
    marginTop: spacing.sm,
    maxWidth: 520,
  },

  preview: {
    marginTop: spacing.xxl,
  },
});
