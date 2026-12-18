import React, { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import { TabScreen } from "../../src/components/navigation/TabScreen";
import { AsyncView } from "../../src/components/ui/AsyncView";
import { BarChart } from "../../src/components/ui/BarChart";
import Card from "../../src/components/ui/Card";
import { Section } from "../../src/components/ui/Section";
import { UnavailableState } from "../../src/components/ui/states";

import { formatNumber, formatShortDate } from "../../src/data/format";
import { useBody } from "../../src/data/hooks";
import { refreshProps } from "../../src/data/resource";
import type { BodyData } from "../../src/data/types";

import { useTheme } from "../../src/theme/ThemeProvider";
import { supabase } from "../../src/lib/supabase";

const EMPTY_DESCRIPTION =
  "Weight history appears here after you add a measurement or connect a source that shares weight data.";

type HistoryEntry = NonNullable<BodyData["history"]>[number];

export default function VitalsScreen() {
  const body = useBody();

  // Keep the latest resource in a ref so the focus callback stays stable.
  // Depending on `body` directly caused an endless refresh loop: refresh()
  // updates state -> new `body` object -> new callback -> effect re-runs.
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const hasFocusedOnce = useRef(false);

  // Refresh the shared body resource only when this tab becomes active again.
  useFocusEffect(
    useCallback(() => {
      // Skip the first focus: useBody() is expected to load on mount.
      // If it does not, remove this check.
      if (!hasFocusedOnce.current) {
        hasFocusedOnce.current = true;
        return;
      }

      const current = bodyRef.current;
      if ("refresh" in current && typeof current.refresh === "function") {
        void current.refresh();
      }
    }, []),
  );

  return (
    <TabScreen title="Vitals" subtitle="HEALTH OVERVIEW" {...refreshProps(body)}>
      <AsyncView
        resource={body}
        unavailable={
          <UnavailableState description={EMPTY_DESCRIPTION} />
        }
      >
        {(data) => <VitalsContent data={data} />}
      </AsyncView>
    </TabScreen>
  );
}

/* ------------------------------------------------------------------ */
/* Wallet-style flipping card stack                                    */
/* ------------------------------------------------------------------ */

const CARD_H = 172;
const PEEK = 64; // visible strip of each card while stacked
const BODY_H = CARD_H - PEEK; // area under the header strip

type WalletCardData = {
  key: string;
  label: string;
  value?: string;
  unit?: string;
  context: string;
  accent: string;
  backTitle: string;
  backText: string;
};

type WalletPalette = {
  panel: string;
  ink: string;
  muted: string;
  border: string;
  dark: boolean;
};

function WalletStack({
  cards,
  initial = null,
  palette,
}: {
  cards: WalletCardData[];
  initial?: number | null;
  palette: WalletPalette;
}) {
  const { panel, ink, muted, border, dark } = palette;
  const count = cards.length;
  const shift = CARD_H - PEEK;
  const baseHeight = PEEK * (count - 1) + CARD_H;

  const [selected, setSelected] = useState<number | null>(initial);
  const [flipped, setFlipped] = useState<number | null>(null);

  const offsets = useRef(cards.map(() => new Animated.Value(0))).current;
  const flips = useRef(cards.map(() => new Animated.Value(0))).current;
  const height = useRef(new Animated.Value(baseHeight)).current;

  // Slide cards below the selected one downward so the selected card is fully visible.
  useEffect(() => {
    const extra = selected !== null && selected < count - 1 ? shift : 0;
    Animated.parallel([
      ...offsets.map((value, i) =>
        Animated.spring(value, {
          toValue: selected !== null && i > selected ? shift : 0,
          useNativeDriver: true,
          friction: 9,
          tension: 70,
        }),
      ),
      Animated.timing(height, {
        toValue: baseHeight + extra,
        duration: 260,
        useNativeDriver: false,
      }),
    ]).start();
  }, [selected, count, shift, baseHeight, offsets, height]);

  // Flip animation.
  useEffect(() => {
    flips.forEach((value, i) => {
      Animated.timing(value, {
        toValue: flipped === i ? 1 : 0,
        duration: 420,
        useNativeDriver: true,
      }).start();
    });
  }, [flipped, flips]);

  const onPressCard = (i: number) => {
    if (selected === i) {
      setFlipped((current) => (current === i ? null : i));
    } else {
      setSelected(i);
      setFlipped(null);
    }
  };

  const backFace = dark ? "#1E352D" : "#F3EFE3";

  return (
    <Animated.View style={[styles.stack, { height }]}>
      {cards.map((card, i) => {
        const frontRotate = flips[i].interpolate({
          inputRange: [0, 1],
          outputRange: ["0deg", "180deg"],
        });
        const backRotate = flips[i].interpolate({
          inputRange: [0, 1],
          outputRange: ["180deg", "360deg"],
        });
        const isSelected = selected === i;

        return (
          <Animated.View
            key={card.key}
            style={[
              styles.walletCard,
              {
                top: i * PEEK,
                zIndex: i,
                transform: [{ translateY: offsets[i] }],
                shadowOpacity: isSelected ? 0.22 : 0.12,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${card.label} card`}
              accessibilityHint={isSelected ? "Double tap to flip" : "Double tap to bring to front"}
              onPress={() => onPressCard(i)}
              style={StyleSheet.absoluteFill}
            >
              {/* FRONT */}
              <Animated.View
                style={[
                  styles.face,
                  { backgroundColor: panel, borderColor: border },
                  { transform: [{ perspective: 1000 }, { rotateY: frontRotate }] },
                ]}
              >
                <View style={[styles.accentBar, { backgroundColor: card.accent }]} />
                <View style={styles.header}>
                  <View style={[styles.dot, { backgroundColor: card.accent }]} />
                  <Text style={[styles.cardLabel, { color: ink }]} numberOfLines={1}>
                    {card.label}
                  </Text>
                  <Text style={[styles.cardHint, { color: muted }]}>
                    {isSelected ? "TAP TO FLIP" : ""}
                  </Text>
                </View>
                <View style={styles.body}>
                  <View style={styles.cardValueLine}>
                    <Text style={[styles.cardValue, { color: ink }]}>{card.value ?? "—"}</Text>
                    {card.value !== undefined && card.unit ? (
                      <Text style={[styles.cardUnit, { color: muted }]}>{card.unit}</Text>
                    ) : null}
                  </View>
                  <Text style={[styles.cardContext, { color: muted }]} numberOfLines={2}>
                    {card.context}
                  </Text>
                </View>
              </Animated.View>

              {/* BACK */}
              <Animated.View
                style={[
                  styles.face,
                  { backgroundColor: backFace, borderColor: border },
                  { transform: [{ perspective: 1000 }, { rotateY: backRotate }] },
                ]}
              >
                <View style={[styles.accentBar, { backgroundColor: card.accent }]} />
                <View style={styles.header}>
                  <View style={[styles.dot, { backgroundColor: card.accent }]} />
                  <Text style={[styles.cardLabel, { color: ink }]} numberOfLines={1}>
                    {card.backTitle}
                  </Text>
                  <Text style={[styles.cardHint, { color: muted }]}>TAP TO FLIP</Text>
                </View>
                <View style={styles.body}>
                  <Text style={[styles.backText, { color: muted }]}>{card.backText}</Text>
                </View>
              </Animated.View>
            </Pressable>
          </Animated.View>
        );
      })}
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */

function VitalsContent({ data }: { data: BodyData }) {
  const { colors, resolvedMode } = useTheme();
  const router = useRouter();
  const dark = resolvedMode === "dark";
  const panel = dark ? "#172923" : "#FFFEFA";
  const ink = dark ? "#F4F1E8" : "#10241D";
  const muted = dark ? "#A9B5AE" : "#607067";
  const border = dark ? "rgba(247,244,236,0.14)" : "rgba(24,61,50,0.14)";
  const accent = dark ? "#B7E6CB" : "#183D32";
  const gold = colors.amber ?? "#D6B47A";
  const palette: WalletPalette = { panel, ink, muted, border, dark };

  const history: HistoryEntry[] = [...(data.history ?? [])]
    .filter((entry) => Number.isFinite(entry.value) && entry.value > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const recentHistory = history.slice(-7);
  const latest = history[history.length - 1];
  const previous = history.length > 1 ? history[history.length - 2] : undefined;
  const latestChange = latest && previous ? latest.value - previous.value : undefined;
  const weeklyChange = data.weekChangeKg;
  const [heightCm, setHeightCm] = useState<number | undefined>(undefined);

  // Read the height saved from Body > Height & BMI.
  useEffect(() => {
    let cancelled = false;

    async function loadHeight() {
      try {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (sessionError || !user) return;

        const { data: profile, error } = await supabase
          .from("profiles")
          .select("height_cm")
          .eq("id", user.id)
          .maybeSingle();

        if (error) throw error;
        if (!cancelled) {
          const value = Number(profile?.height_cm);
          setHeightCm(
            profile?.height_cm != null && Number.isFinite(value) && value > 0
              ? value
              : undefined,
          );
        }
      } catch (error) {
        console.warn("Height could not be loaded for BMI:", error);
      }
    }

    void loadHeight();
    return () => {
      cancelled = true;
    };
  }, []);

  const bmi =
    data.weightKg !== undefined && heightCm !== undefined
      ? data.weightKg / Math.pow(heightCm / 100, 2)
      : undefined;
  const bmiLabel =
    bmi === undefined
      ? "Add height to calculate"
      : bmi < 18.5
        ? "Underweight range"
        : bmi < 25
          ? "Healthy range"
          : bmi < 30
            ? "Overweight range"
            : "Obesity range";

  const weightContext =
    weeklyChange !== undefined
      ? `${weeklyChange > 0 ? "+" : weeklyChange < 0 ? "−" : ""}${formatNumber(Math.abs(weeklyChange), 1)} kg over the last week`
      : latestChange !== undefined
        ? `${latestChange > 0 ? "+" : latestChange < 0 ? "−" : ""}${formatNumber(Math.abs(latestChange), 1)} kg since previous entry`
        : data.weightKg === undefined
          ? "Add your first measurement"
          : "Keep logging to see your trend";

  const openBody = () => router.push("/(tabs)/body" as never);

  const measurementCards: WalletCardData[] = [
    {
      key: "weight",
      label: "Weight",
      value: data.weightKg !== undefined ? formatNumber(data.weightKg, 1) : undefined,
      unit: "kg",
      context: data.weightKg === undefined ? "No weight data" : "Latest recorded value",
      accent: dark ? "#9FA8FF" : "#534AB7",
      backTitle: "About this value",
      backText:
        "Your most recent recorded weight. Manual entries take priority over synced entries for the same date.",
    },
    {
      key: "weekly",
      label: "Weekly change",
      value:
        weeklyChange !== undefined
          ? `${weeklyChange > 0 ? "+" : weeklyChange < 0 ? "−" : ""}${formatNumber(Math.abs(weeklyChange), 1)}`
          : undefined,
      unit: "kg",
      context: weeklyChange === undefined ? "Needs 2+ recent entries" : "Newest minus oldest",
      accent:
        weeklyChange === undefined ? gold : weeklyChange > 0 ? gold : dark ? "#B7E6CB" : "#6FAD91",
      backTitle: "How it's calculated",
      backText:
        "Difference between the newest and oldest entries from the last week. At least two recent entries are needed.",
    },
    {
      key: "bmi",
      label: "BMI",
      value: bmi !== undefined ? formatNumber(bmi, 1) : undefined,
      context: bmiLabel,
      accent: dark ? "#B7E6CB" : "#6FAD91",
      backTitle: "How BMI is calculated",
      backText:
        heightCm !== undefined
          ? `Latest weight (${formatNumber(data.weightKg ?? 0, 1)} kg) divided by height squared (${formatNumber(heightCm, 1)} cm). Update or delete your height in Body > Height & BMI.`
          : "BMI needs both your latest weight and a saved height. Add your height in Body > Height & BMI.",
    },
  ];

  const vitalCards: WalletCardData[] = [
    {
      key: "hr",
      label: "Heart rate",
      context: "No connected reading",
      unit: "bpm",
      accent: colors.ringMove,
      backTitle: "Not connected",
      backText: "Appears when a supported device or service shares heart rate data.",
    },
    {
      key: "hrv",
      label: "HRV",
      context: "No connected reading",
      unit: "ms",
      accent: colors.ringExercise,
      backTitle: "Not connected",
      backText: "Appears when a supported device or service shares heart rate variability.",
    },
    {
      key: "spo2",
      label: "Blood oxygen",
      context: "No connected reading",
      unit: "%",
      accent: colors.ringStand,
      backTitle: "Not connected",
      backText: "Appears when a supported device or service shares blood oxygen data.",
    },
    {
      key: "bp",
      label: "Blood pressure",
      context: "No connected reading",
      unit: "mmHg",
      accent: colors.amber,
      backTitle: "Not connected",
      backText: "Appears when a supported device or service shares blood pressure readings.",
    },
  ];

  return (
    <>
      <View style={[styles.hero, { backgroundColor: panel, borderColor: border }]}>
        <View style={styles.heroCopy}>
          <Text style={[styles.eyebrow, { color: muted }]}>YOUR BODY JOURNAL</Text>
          <Text style={[styles.heroTitle, { color: ink }]}>Current weight</Text>
          <View style={styles.weightLine}>
            <Text style={[styles.weightValue, { color: ink }]}>
              {data.weightKg !== undefined ? formatNumber(data.weightKg, 1) : "—"}
            </Text>
            {data.weightKg !== undefined ? <Text style={[styles.weightUnit, { color: muted }]}>kg</Text> : null}
          </View>
          <Text style={[styles.context, { color: muted }]}>{weightContext}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openBody}
          style={({ pressed }) => [
            styles.primaryButton,
            { backgroundColor: accent, opacity: pressed ? 0.82 : 1 },
          ]}
        >
          <Text style={[styles.primaryButtonText, { color: dark ? "#10241D" : "#F7F4EC" }]}>
            Manage weight & history
          </Text>
          <Text style={[styles.buttonArrow, { color: dark ? "#10241D" : "#F7F4EC" }]}>›</Text>
        </Pressable>
      </View>

      <Section title="Body measurements" description="Tap a card to bring it forward, tap again to flip it.">
        <WalletStack cards={measurementCards} initial={0} palette={palette} />
      </Section>

      <Section title="Weight trend" description="Your most recent recorded measurements.">
        <Card>
          {recentHistory.length >= 2 ? (
            <BarChart
              title="Weight (kg)"
              data={recentHistory.map((entry) => ({ date: formatShortDate(entry.date), value: entry.value }))}
              color={dark ? "#9FA8FF" : "#534AB7"}
              formatValue={(value) => `${formatNumber(value, 1)} kg`}
            />
          ) : (
            <View style={styles.emptyTrend}>
              <Text style={[styles.emptyTitle, { color: ink }]}>Build your trend</Text>
              <Text style={[styles.emptyText, { color: muted }]}>
                {history.length === 1
                  ? `Your first entry is ${formatNumber(history[0].value, 1)} kg. Add another measurement to see a trend.`
                  : EMPTY_DESCRIPTION}
              </Text>
              <Pressable accessibilityRole="button" onPress={openBody}>
                <Text style={[styles.inlineLink, { color: accent }]}>Add a weight entry →</Text>
              </Pressable>
            </View>
          )}
          {latest ? (
            <Text style={[styles.lastUpdated, { color: muted }]}>Latest entry: {formatShortDate(latest.date)}</Text>
          ) : null}
        </Card>
      </Section>

      <Section title="Additional vitals" description="These metrics appear when a supported device or service provides them.">
        <WalletStack cards={vitalCards} palette={palette} />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { borderWidth: 1, borderRadius: 22, padding: 18, marginBottom: 8, gap: 16 },
  heroCopy: { gap: 6 },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  heroTitle: { fontSize: 20, fontWeight: "700", letterSpacing: -0.4 },
  weightLine: { flexDirection: "row", alignItems: "baseline", gap: 7 },
  weightValue: { fontSize: 42, fontWeight: "700", letterSpacing: -1.5 },
  weightUnit: { fontSize: 15, fontWeight: "700" },
  context: { fontSize: 13, lineHeight: 19 },
  primaryButton: { minHeight: 46, borderRadius: 14, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  primaryButtonText: { fontSize: 13, fontWeight: "700" },
  buttonArrow: { fontSize: 24, lineHeight: 28, includeFontPadding: false, textAlignVertical: "center" },
  emptyTrend: { paddingVertical: 8, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyText: { fontSize: 12, lineHeight: 18 },
  inlineLink: { fontSize: 12, fontWeight: "800", marginTop: 3 },
  lastUpdated: { fontSize: 10, marginTop: 12 },
  note: { borderWidth: 1, borderRadius: 18, padding: 15, marginTop: 8, marginBottom: 20, gap: 5 },
  noteTitle: { fontSize: 13, fontWeight: "800" },
  noteText: { fontSize: 11, lineHeight: 17 },

  // Wallet stack
  stack: { width: "100%", marginBottom: 12 },
  walletCard: {
    position: "absolute",
    left: 0,
    right: 0,
    height: CARD_H,
    borderRadius: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -3 },
    shadowRadius: 8,
    elevation: 4,
  },
  face: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderRadius: 22,
    overflow: "hidden",
    backfaceVisibility: "hidden",
  },
  accentBar: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },

  // Header strip: exactly PEEK tall, everything vertically centered
  header: {
    height: PEEK,
    paddingHorizontal: 18,
    paddingTop: 4, // offsets the 4px accent bar so content is truly centered
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  cardLabel: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "800", letterSpacing: -0.2, includeFontPadding: false },
  cardHint: { fontSize: 9, lineHeight: 12, fontWeight: "700", letterSpacing: 1.2, textAlign: "right", minWidth: 70 },

  // Body area: fills the rest of the card, content centered
  body: {
    height: BODY_H,
    paddingHorizontal: 18,
    paddingBottom: 8,
    justifyContent: "center",
    gap: 4,
  },
  cardValueLine: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  cardValue: { fontSize: 34, lineHeight: 40, fontWeight: "700", letterSpacing: -1, includeFontPadding: false },
  cardUnit: { fontSize: 14, lineHeight: 18, fontWeight: "700" },
  cardContext: { fontSize: 12, lineHeight: 17 },
  backText: { fontSize: 12, lineHeight: 18 },
});