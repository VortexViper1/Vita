import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";
import { BrandLogo } from "../../src/theme/Brandlogo";
import { useTheme } from "../../src/theme/ThemeProvider";

const MINT = "#B7E6CB";
const DEEP = "#183D32";

const WEEK = [
  { day: "M", value: 0.5 },
  { day: "T", value: 0.72 },
  { day: "W", value: 0.38 },
  { day: "T", value: 0.84 },
  { day: "F", value: 0.62 },
  { day: "S", value: 0.46 },
  { day: "S", value: 0.9 },
];

const TODAY = 6;
const MOODS = [
  { label: "Rough", icon: "cloudy-outline" as const },
  { label: "Okay", icon: "partly-sunny-outline" as const },
  { label: "Good", icon: "sunny-outline" as const },
];

function useBrand() {
  const { colors, resolvedMode } = useTheme();
  const dark = resolvedMode === "dark";

  return {
    dark,
    bg: dark ? colors.background : "#F7F4EC",
    card: dark ? "#16241E" : "#FFFDF7",
    line: dark ? "#263A31" : "#E2DBCB",
    ink: dark ? "#F4F1E8" : "#10241D",
    soft: dark ? "#A9B5AE" : "#4C5E56",
    accent: dark ? MINT : DEEP,
    onAccent: dark ? DEEP : "#F7F4EC",
    idle: dark ? "#2A4037" : "#DAD3C0",
    chip: dark ? "#1F332A" : "#EFE9DA",
    glow: dark ? "rgba(183,230,203,0.09)" : "rgba(24,61,50,0.07)",
  };
}

type Brand = ReturnType<typeof useBrand>;

function WeekPreview({ brand }: { brand: Brand }) {
  const [selectedMood, setSelectedMood] = useState(2);
  const bars = useRef(WEEK.map(() => new Animated.Value(0))).current;
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.timing(reveal, {
      toValue: 1,
      duration: 560,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    const chart = Animated.stagger(
      55,
      bars.map((bar) =>
        Animated.spring(bar, {
          toValue: 1,
          friction: 8,
          tension: 55,
          useNativeDriver: false,
        }),
      ),
    );

    entrance.start();
    chart.start();

    return () => {
      entrance.stop();
      chart.stop();
      bars.forEach((bar) => bar.stopAnimation());
    };
  }, [bars, reveal]);

  return (
    <Animated.View
      style={[
        styles.previewCard,
        {
          backgroundColor: brand.card,
          borderColor: brand.line,
          opacity: reveal,
          transform: [
            {
              translateY: reveal.interpolate({
                inputRange: [0, 1],
                outputRange: [20, 0],
              }),
            },
          ],
        },
      ]}
    >
      <View style={styles.previewHeader}>
        <View>
          <Text style={[styles.cardEyebrow, { color: brand.soft }]}>
            YOUR RHYTHM
          </Text>
          <Text style={[styles.cardTitle, { color: brand.ink }]}>
            A week, at a glance
          </Text>
        </View>
        <View style={[styles.previewBadge, { backgroundColor: brand.chip }]}>
          <Ionicons name="sparkles-outline" size={13} color={brand.accent} />
          <Text style={[styles.previewBadgeText, { color: brand.soft }]}>
            PREVIEW
          </Text>
        </View>
      </View>

      <View style={styles.chart}>
        {WEEK.map((item, index) => {
          const isToday = index === TODAY;

          return (
            <View key={`${item.day}-${index}`} style={styles.chartColumn}>
              <View style={styles.barTrack}>
                <Animated.View
                  style={[
                    styles.barFill,
                    {
                      backgroundColor: isToday ? brand.accent : brand.idle,
                      height: bars[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: ["4%", `${item.value * 100}%`],
                      }),
                    },
                  ]}
                >
                  {isToday ? (
                    <View style={styles.todayBarDot} />
                  ) : null}
                </Animated.View>
              </View>
              <Text
                style={[
                  styles.dayLabel,
                  { color: isToday ? brand.ink : brand.soft },
                  isToday && styles.todayLabel,
                ]}
              >
                {item.day}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={[styles.chartDivider, { backgroundColor: brand.line }]} />

      <View style={styles.moodHeader}>
        <View>
          <Text style={[styles.moodQuestion, { color: brand.ink }]}>
            How are you feeling?
          </Text>
          <Text style={[styles.moodHint, { color: brand.soft }]}>
            A little check-in goes a long way.
          </Text>
        </View>
        <Ionicons name="heart-outline" size={19} color={brand.accent} />
      </View>

      <View style={styles.moodOptions}>
        {MOODS.map((mood, index) => {
          const active = selectedMood === index;

          return (
            <Pressable
              key={mood.label}
              onPress={() => setSelectedMood(index)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${mood.label} mood`}
              style={[
                styles.moodOption,
                {
                  backgroundColor: active ? brand.accent : brand.chip,
                  borderColor: active ? brand.accent : brand.line,
                },
              ]}
            >
              <Ionicons
                name={mood.icon}
                size={16}
                color={active ? brand.onAccent : brand.soft}
              />
              <Text
                style={[
                  styles.moodLabel,
                  { color: active ? brand.onAccent : brand.ink },
                ]}
              >
                {mood.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

export default function WelcomeScreen() {
  const brand = useBrand();
  const insets = useSafeAreaInsets();
  const navigate = useTransitionNavigate();
  const { height: windowHeight } = useWindowDimensions();

  const entrance = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const reveal = Animated.timing(entrance, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    const ambient = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 4800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 4800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    reveal.start();
    ambient.start();

    return () => {
      reveal.stop();
      ambient.stop();
    };
  }, [drift, entrance]);

  const goToRegister = useCallback(
    () => navigate("/(auth)/register"),
    [navigate],
  );
  const goToLogin = useCallback(
    () => navigate("/(auth)/login"),
    [navigate],
  );

  const entranceStyle = {
    opacity: entrance,
    transform: [
      {
        translateY: entrance.interpolate({
          inputRange: [0, 1],
          outputRange: [16, 0],
        }),
      },
    ],
  };

  const ambientStyle = {
    transform: [
      {
        translateY: drift.interpolate({
          inputRange: [0, 1],
          outputRange: [8, -8],
        }),
      },
      {
        scale: drift.interpolate({
          inputRange: [0, 1],
          outputRange: [0.96, 1.04],
        }),
      },
    ],
  };

  const compact = windowHeight < 760;

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: brand.bg,
          paddingTop: insets.top,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            minHeight: Math.max(
              0,
              windowHeight - insets.top - insets.bottom,
            ),
            paddingBottom: Math.max(insets.bottom, 16) + 10,
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Animated.View style={[styles.topBar, entranceStyle]}>
          <BrandLogo height={30} />
          <Pressable
            onPress={goToLogin}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel="Sign in to your account"
            style={({ pressed }) => [
              styles.signInButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.signInText, { color: brand.ink }]}>
              Sign in
            </Text>
            <Ionicons name="arrow-forward" size={15} color={brand.accent} />
          </Pressable>
        </Animated.View>

        <Animated.View
          style={[
            styles.hero,
            compact && styles.heroCompact,
            entranceStyle,
          ]}
        >
          <View style={[styles.eyebrow, { backgroundColor: brand.chip }]}>
            <Ionicons name="leaf-outline" size={14} color={brand.accent} />
            <Text style={[styles.eyebrowText, { color: brand.soft }]}>
              A GENTLER WAY TO TRACK WELLNESS
            </Text>
          </View>

          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.15}
            style={[
              styles.headline,
              { color: brand.ink },
              compact && styles.headlineCompact,
            ]}
          >
            Get to know{"\n"}
            <Text style={{ color: brand.accent }}>yourself,</Text>{"\n"}
            a little better.
          </Text>

          <Text style={[styles.description, { color: brand.soft }]}>
            Sleep, movement, nutrition and mood — brought together to help you
            notice the little things that make a difference.
          </Text>
        </Animated.View>

        <View style={styles.previewStage}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ambientGlow,
              { backgroundColor: brand.glow },
              ambientStyle,
            ]}
          />
          <WeekPreview brand={brand} />
        </View>

        <Animated.View style={[styles.actions, entranceStyle]}>
          <Pressable
            onPress={goToRegister}
            accessibilityRole="button"
            accessibilityLabel="Create your Anthrop account"
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: brand.accent,
                shadowColor: brand.accent,
              },
              pressed && styles.primaryPressed,
            ]}
          >
            <Text style={[styles.primaryButtonText, { color: brand.onAccent }]}>
              Get started
            </Text>
            <View
              style={[
                styles.buttonIcon,
                { backgroundColor: `${brand.onAccent}18` },
              ]}
            >
              <Ionicons
                name="arrow-forward"
                size={17}
                color={brand.onAccent}
              />
            </View>
          </Pressable>

          <Pressable
            onPress={goToLogin}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.loginPrompt,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.loginPromptText, { color: brand.soft }]}>
              Already have an account?{" "}
              <Text style={{ color: brand.ink, fontWeight: "800" }}>
                Sign in
              </Text>
            </Text>
          </Pressable>

          <View style={styles.footer}>
            <Ionicons
              name="lock-closed-outline"
              size={11}
              color={brand.soft}
            />
            <Text style={[styles.footerText, { color: brand.soft }]}>
              Your health journey. Your data. Your pace.
            </Text>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 24,
  },
  scrollContent: {
    flexGrow: 1,
  },
  topBar: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  signInButton: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  signInText: {
    fontSize: 14,
    fontWeight: "700",
  },
  hero: {
    marginTop: 24,
    flexShrink: 0,
  },
  heroCompact: {
    marginTop: 12,
  },
  eyebrow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    marginBottom: 16,
  },
  eyebrowText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.05,
  },
  headline: {
    fontSize: 43,
    lineHeight: 47,
    fontWeight: "800",
    letterSpacing: -1.9,
  },
  headlineCompact: {
    fontSize: 38,
    lineHeight: 41,
  },
  description: {
    marginTop: 12,
    maxWidth: 340,
    fontSize: 14.5,
    lineHeight: 22,
    letterSpacing: 0.05,
  },
  previewStage: {
    flex: 1,
    minHeight: 250,
    justifyContent: "center",
    paddingVertical: 18,
  },
  ambientGlow: {
    position: "absolute",
    alignSelf: "center",
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  previewCard: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    borderRadius: 25,
    borderWidth: 1,
    padding: 18,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.08,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardEyebrow: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.35,
  },
  cardTitle: {
    marginTop: 4,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.45,
  },
  previewBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
  },
  previewBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.9,
  },
  chart: {
    height: 112,
    flexDirection: "row",
    gap: 9,
    marginTop: 18,
  },
  chartColumn: {
    flex: 1,
    alignItems: "center",
  },
  barTrack: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
    overflow: "hidden",
    borderRadius: 10,
    backgroundColor: "rgba(128,145,133,0.07)",
  },
  barFill: {
    width: "100%",
    minHeight: 4,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 5,
  },
  todayBarDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(24,61,50,0.52)",
  },
  dayLabel: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: "600",
  },
  todayLabel: {
    fontWeight: "900",
  },
  chartDivider: {
    height: StyleSheet.hairlineWidth,
    marginTop: 16,
  },
  moodHeader: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  moodQuestion: {
    fontSize: 13,
    fontWeight: "800",
  },
  moodHint: {
    marginTop: 3,
    fontSize: 11,
  },
  moodOptions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  moodOption: {
    flex: 1,
    minHeight: 39,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
  },
  moodLabel: {
    fontSize: 12,
    fontWeight: "700",
  },
  actions: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    gap: 3,
  },
  primaryButton: {
    minHeight: 58,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.17,
    shadowRadius: 16,
    elevation: 3,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  buttonIcon: {
    position: "absolute",
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryPressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.92,
  },
  loginPrompt: {
    minHeight: 43,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  loginPromptText: {
    fontSize: 13,
  },
  footer: {
    marginTop: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  footerText: {
    fontSize: 10,
    letterSpacing: 0.15,
  },
  pressed: {
    opacity: 0.72,
  },
});
