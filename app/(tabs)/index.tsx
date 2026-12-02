import React, { useCallback, useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";
import { Image, View } from "react-native";
import { supabase } from "../../src/lib/supabase";
import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";

import type { Href } from "expo-router";
import { useFocusEffect } from "expo-router";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { HeroRing, RingHero } from "../../src/components/ui/Ringhero";
import Card from "../../src/components/ui/Card";
import { ListRow } from "../../src/components/ui/ListRow";
import { Metric } from "../../src/components/ui/Metric";
import { PhotoStack, type StackItem } from "../../src/components/ui/Photostack";
import { Section } from "../../src/components/ui/Section";
import { TileGrid } from "../../src/components/ui/Tilegrid";
import { Text } from "../../src/components/ui/Text";
import { useStackSize } from "../../src/components/ui/Usestacksize";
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
import { borderWidth, radius, spacing } from "../../src/theme/spacing";

// Shown only in the "not connected" state.
const STEP_GOAL = "10,000";
const HYDRATION_TARGET = "2.5 L";

// Smaller than the original 1000px: these are shown as cards, so the extra
// pixels only slow the first load.
const IMG_STEPS = "https://images.pexels.com/photos/260044/pexels-photo-260044.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";
const IMG_HYDRATION = "https://images.pexels.com/photos/10415537/pexels-photo-10415537.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";
const IMG_SLEEP = "https://images.pexels.com/photos/6754022/pexels-photo-6754022.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";
const IMG_WEIGHT = "https://images.pexels.com/photos/27810154/pexels-photo-27810154.jpeg?auto=compress&cs=tinysrgb&w=700&h=700&fit=crop";

const SCORE_SEGMENTS = 10;
const SEGMENT_INDEXES = Array.from({ length: SCORE_SEGMENTS }, (_, i) => i);

function formatMonthYear(): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function streakText(score: DailyScore): string | undefined {
  return score.streakDays !== undefined
    ? `${score.streakDays}-day streak`
    : undefined;
}

function goalsText(score: DailyScore): string | undefined {
  return score.goalsComplete !== undefined && score.goalsTotal !== undefined
    ? `${score.goalsComplete} of ${score.goalsTotal} goals complete`
    : undefined;
}

function dataOf<T>(resource: Resource<T>): T | undefined {
  return resource.status === "ready" ? resource.data : undefined;
}

function statusText(resource: Resource<unknown>): string | undefined {
  if (resource.status === "loading") return "Loading…";
  if (resource.status === "error") return "Couldn't load";
  return undefined;
}

function volumeText(ml: number): string {
  const { value, unit } = formatVolume(ml);
  return `${value} ${unit}`;
}

function refreshIfAvailable(resource: unknown) {
  if (resource && typeof resource === "object" && "refresh" in resource) {
    const refresh = (resource as { refresh?: unknown }).refresh;
    if (typeof refresh === "function") void refresh.call(resource);
  }
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const stackSize = useStackSize();

  // IMPORTANT: the hook must be inside the component.
  const go = useTransitionNavigate();

  const [username, setUsername] = useState("Your account");
  const [loggingOut, setLoggingOut] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        // getSession() reads the local session; getUser() makes a network
        // round trip to the auth server on every call.
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (!user || !active) return;

        // Show a name right away from the session, then upgrade it from the profile.
        setUsername(
          user.user_metadata?.full_name || user.email?.split("@")[0] || "Your account",
        );

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();

        if (!active) return;
        if (!profileError && profile?.full_name) {
          setUsername(profile.full_name);
        }
      } catch {
        // Keep the default name if the profile can't be loaded.
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError("Unable to log out. Please try again.");
        return;
      }
      go("/(auth)/welcome");
    } catch {
      setAuthError("Unable to log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  const score = useDailyScore();
  const activity = useActivity();
  const hydration = useHydration();
  const nutrition = useNutrition();
  const sleep = useSleep();
  const body = useBody();

  // Keep the latest resources in a ref so the focus callback stays stable.
  // Depending on them directly caused an endless refresh loop: refresh()
  // updates state -> new resource objects -> new callback -> effect re-runs.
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

  // Refresh database-backed values only when returning to Today.
  useFocusEffect(
    useCallback(() => {
      // Skip the first focus: the hooks are expected to load on mount.
      // If they do not, remove this check.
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

  const resources: Resource<unknown>[] = [
    score,
    activity,
    hydration,
    nutrition,
    sleep,
    body,
  ];

  const hasSource = resources.some((r) => r.status !== "unavailable");

  const ready = resources.filter(
    (r): r is Extract<Resource<unknown>, { status: "ready" }> =>
      r.status === "ready",
  );

  const refreshing = ready.some((r) => r.refreshing);

  const onRefresh =
    ready.length > 0 ? () => ready.forEach((r) => r.refresh()) : undefined;

  const a = dataOf(activity);
  const h = dataOf(hydration);
  const n = dataOf(nutrition);
  const s = dataOf(sleep);
  const b = dataOf(body);

  // Sync current health progress and push token to Supabase.
  // AsyncStorage deduplication in goalReminders.ts prevents repeat reminders
  // for the same goal on the same local calendar day on this device.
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
      console.warn("Vīta goal progress sync failed:", error);
    });
  }, [a, h, s]);

  /*
   * HERO RINGS
   */
  const rings: HeroRing[] = [];

  if (activity.status !== "unavailable") {
    rings.push({
      label: "Steps",
      value: a ? `${formatNumber(a.steps)} / ${formatNumber(a.stepGoal)}` : "—",
      color: colors.primary,
      progress: a ? progressOf(a.steps, a.stepGoal) : 0,
    });
  }

  if (hydration.status !== "unavailable") {
    rings.push({
      label: "Hydration",
      value: h ? volumeText(h.intakeMl) : "—",
      color: colors.ringStand,
      progress: h ? progressOf(h.intakeMl, h.targetMl) : 0,
    });
  }

  if (sleep.status !== "unavailable") {
    rings.push({
      label: "Sleep",
      value: s ? formatDuration(s.durationMin) : "—",
      color: colors.blue,
      progress: s ? progressOf(s.durationMin, s.targetMin ?? 480) : 0,
    });
  }

  /*
   * HIGHLIGHTS
   *
   * PhotoStack expects: image: { uri: "..." }
   */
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
        subtitle: `${formatNumber(b.weightKg, 1)}  kg`,
        image: { uri: IMG_WEIGHT },
      },
  ].filter(Boolean) as StackItem[];

  const kcal = a?.activeKcal;
  const water = h ? formatVolume(h.intakeMl) : undefined;

  const firstName = username.split(" ")[0];
  const initial = (firstName[0] ?? "G").toUpperCase();
  const today = new Date();

  const glassButton = {
    backgroundColor: colors.glassFill,
    borderColor: colors.glassBorder,
  };

  return (
    <TabScreen
      title="Today"
      subtitle="YOUR HEALTH"
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {/* HEADER */}
      <View style={styles.topBar}>
        <View
          style={[styles.brandPill, glassButton]}
          accessible
          accessibilityLabel="Vita"
        >
<View style={styles.brandMark}>
  <Image
    source={require("../../assets/images/ringlogo.png")}
    style={styles.brandLogo}
    resizeMode="contain"
    accessibilityLabel="Vīta logo"
  />
</View>
          <Text variant="bodyMedium">Vita</Text>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => go("/settings" as Href)}
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
            style={({ pressed }) => [
              styles.avatar,
              { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text
              variant="bodySmall"
              style={[styles.avatarText, { color: colors.background }]}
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
              { opacity: loggingOut ? 0.5 : pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons name="log-out-outline" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      <View style={styles.dateRow}>
        <View style={[styles.dateBadge, glassButton]}>
          <Text variant="caption" style={{ color: colors.primary }}>
            {today.getDate()}
          </Text>
        </View>
        <Text variant="bodySmall" tone="secondary">
          {formatMonthYear()}
        </Text>
      </View>

      <View style={styles.greeting}>
        <Text variant="display" numberOfLines={1}>
          Welcome,
        </Text>
        <Text variant="display" numberOfLines={1} style={{ color: colors.mint }}>
           {firstName}
        </Text>
      </View>

      {authError ? (
        <Text tone="secondary" style={styles.errorText}>
          {authError}
        </Text>
      ) : null}

      {hasSource ? (
        <>
          <View style={styles.ctaRow}>
            <Pressable
              onPress={() => go("/progress" as Href)}
              accessibilityRole="button"
              accessibilityLabel="View progress"
              style={({ pressed }) => [
                styles.cta,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text variant="bodyMedium" style={{ color: colors.background }}>
                View progress
              </Text>
              <Ionicons name="arrow-forward" size={18} color={colors.background} />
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
              <Ionicons name="walk-outline" size={20} color={colors.text} />
            </Pressable>
          </View>

          {/* DAILY SCORE */}
          {score.status === "ready" ? (
            <Card
              accessible
              accessibilityLabel={`Daily score ${formatNumber(score.data.value)} out of 100`}
              style={styles.scoreCard}
            >
              <View style={styles.scoreHeader}>
                <View style={styles.scoreTitle}>
                  <View style={[styles.chipIcon, { backgroundColor: colors.glassGradientStart }]}>
                    <Ionicons name="fitness-outline" size={18} color={colors.primary} />
                  </View>
                  <Text variant="heading3">Daily score</Text>
                </View>

                {streakText(score.data) ? (
                  <View style={[styles.statusChip, { backgroundColor: colors.surfaceAlt }]}>
                    <Text variant="caption" tone="accent">
                      {streakText(score.data)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.scoreValue}>
                <Text variant="metric">{formatNumber(score.data.value)}</Text>
                <Text tone="secondary" style={styles.scoreUnit}>
                  /100
                </Text>
              </View>

              <View style={styles.segments}>
                {SEGMENT_INDEXES.map((i) => {
                  const filled =
                    i < Math.round(Math.min(Math.max(score.data.value, 0), 100) / 10);
                  return (
                    <View
                      key={i}
                      style={[
                        styles.segment,
                        { backgroundColor: filled ? colors.primary : colors.surfaceMuted },
                      ]}
                    />
                  );
                })}
              </View>

              {goalsText(score.data) ? (
                <Text variant="bodySmall" tone="secondary">
                  {goalsText(score.data)}
                </Text>
              ) : null}
            </Card>
          ) : null}

          {/* RINGS */}
          {rings.length > 0 ? (
            <Pressable
              onPress={() => go("/activity" as Href)}
              accessibilityRole="button"
              accessibilityHint="Opens activity details"
              style={styles.hero}
            >
              <RingHero rings={rings} />
            </Pressable>
          ) : null}

          {/* DETAILS */}
          <View style={styles.sectionIntro}>
            <Text variant="label" tone="muted">
              YOUR HEALTH
            </Text>
            <Text variant="heading2">The details</Text>
          </View>

          <TileGrid>
            {activity.status !== "unavailable" ? (
              <NavTile
                href="/activity"
                spoken={`Active energy: ${kcal !== undefined ? `${formatNumber(kcal)} kcal` : "no data"}`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Active energy"
                  accent={colors.ringExercise}
                  icon={<Ionicons name="flame-outline" size={16} color={colors.ringExercise} />}
                  value={kcal !== undefined ? formatNumber(kcal) : undefined}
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
                spoken={`Hydration: ${h ? volumeText(h.intakeMl) : "no data"}`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Hydration"
                  accent={colors.ringStand}
                  icon={<Ionicons name="water-outline" size={16} color={colors.ringStand} />}
                  value={water?.value}
                  unit={water?.unit}
                  context={statusText(hydration)}
                />
              </NavTile>
            ) : null}

            {nutrition.status !== "unavailable" ? (
              <NavTile
                href="/nutrition"
                spoken={`Nutrition: ${n ? `${formatNumber(n.calories)} calories` : "no data"}`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Nutrition"
                  accent={colors.amber}
                  icon={<Ionicons name="restaurant-outline" size={16} color={colors.amber} />}
                  value={n ? formatNumber(n.calories) : undefined}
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
                spoken={`Sleep: ${s ? formatDuration(s.durationMin) : "no data"}`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Sleep"
                  accent={colors.blue}
                  icon={<Ionicons name="moon-outline" size={16} color={colors.blue} />}
                  value={s ? formatDuration(s.durationMin) : undefined}
                  context={s?.score !== undefined ? `Score ${s.score}` : statusText(sleep)}
                />
              </NavTile>
            ) : null}

            {body.status !== "unavailable" ? (
              <NavTile
                href="/body"
                spoken={`Weight: ${b?.weightKg !== undefined ? `${formatNumber(b.weightKg, 1)} kg` : "no data"}`}
              >
                <Metric
                  tile
                  square
                  size="small"
                  label="Weight"
                  accent={colors.mint}
                  icon={<Ionicons name="scale-outline" size={16} color={colors.mint} />}
                  value={b?.weightKg !== undefined ? formatNumber(b.weightKg, 1) : undefined}
                  unit={b?.weightKg !== undefined ? "kg" : undefined}
                  context={statusText(body)}
                />
              </NavTile>
            ) : null}
          </TileGrid>

          {highlights.length > 0 ? (
            <Section
              title="Highlights"
              description="A few things worth checking in on."
            >
              <PhotoStack items={highlights} size={stackSize} />
            </Section>
          ) : null}
        </>
      ) : (
        <ConnectPrompt />
      )}
    </TabScreen>
  );
}

/**
 * A tile that opens its detail screen.
 */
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

  return (
    <Pressable
      onPress={() => go(href as Href)}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint="Opens details"
      style={({ pressed }) => ({
        opacity: pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {children}
    </Pressable>
  );
}

/**
 * Shown when no health source is connected.
 */
function ConnectPrompt() {
  const stackSize = useStackSize();

  return (
    <>
      <Text
        variant="heading1"
        accessibilityRole="header"
        style={styles.headline}
      >
        Connect a health source
      </Text>

      <Text tone="secondary" style={styles.lead}>
        Your activity, sleep, hydration and recovery metrics will appear here
        once a supported health source is connected.
      </Text>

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
    </>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },
  brandPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
  },
brandMark: {
  width: 42,
  height: 42,
  backgroundColor: "transparent",
  alignItems: "center",
  justifyContent: "center",
},

brandLogo: {
  width: 42,
  height: 42,
  resizeMode: "contain",
},
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontWeight: "700" },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  dateBadge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: borderWidth.thin,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: { marginTop: spacing.md },
  errorText: { marginTop: spacing.sm },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
  },
  scoreCard: {
    marginTop: spacing.xl,
    gap: spacing.md,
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
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  statusChip: {
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
  },
  scoreValue: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  scoreUnit: { marginLeft: spacing.xs },
  segments: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    height: 8,
    borderRadius: radius.pill,
  },
  hero: {
    marginTop: spacing.lg,
  },
  sectionIntro: {
    gap: spacing.xs,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  headline: { marginTop: spacing.xl },
  lead: { marginTop: spacing.sm, maxWidth: 520 },
  preview: { marginTop: spacing.xl },
});