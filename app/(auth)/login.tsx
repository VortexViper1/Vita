import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { supabase } from "../../src/lib/supabase";
import { useKeyboardVisible } from "../../src/hooks/Usekeyboardvisible";
import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";
import { RotatingVitaRing } from "../../src/components/ui/RotatingVitaRing";
import { Button } from "../../src/components/ui/Button";
import { TextField } from "../../src/components/ui/TextField";
import { TextLink } from "../../src/components/ui/TextLink";
import { BrandLogo } from "../../src/theme/Brandlogo";
import { useTheme } from "../../src/theme/ThemeProvider";
import { radius, spacing } from "../../src/theme/spacing";

const SERIF = Platform.select({ ios: "Georgia", default: "serif" });
const MINT = "#B7E6CB";
const DEEP = "#183D32";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AUTH_CALLBACK_URL = "healthtracker://auth/callback";

function useBrand() {
  const { colors, resolvedMode } = useTheme();
  const dark = resolvedMode === "dark";

  return {
    dark,
    red: colors.red,
    bg: dark ? "#07120E" : "#F7F4EC",
    ink: dark ? "#F4F1E8" : "#10241D",
    soft: dark ? "#A9B5AE" : "#4C5E56",
    accent: dark ? MINT : DEEP,
    accentBright: dark ? "#9AF0C2" : "#286B51",
    line: dark
      ? "rgba(247,244,236,0.15)"
      : "rgba(24,61,50,0.17)",
    glassFill: dark
      ? "rgba(17,39,30,0.78)"
      : "rgba(255,255,255,0.68)",
    glassBorder: dark
      ? "rgba(215,255,231,0.13)"
      : "rgba(24,61,50,0.12)",
    field: dark ? "rgba(4,15,10,0.42)" : "rgba(255,255,255,0.72)",
  };
}

function AmbientShapes({
  dark,
  accent,
  line,
}: {
  dark: boolean;
  accent: string;
  line: string;
}) {
  const drift = useSharedValue(0);
  const rotation = useSharedValue(0);
  const breathe = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    cancelAnimation(drift);
    cancelAnimation(rotation);
    cancelAnimation(breathe);

    if (reduceMotion) {
      drift.value = 0.5;
      rotation.value = 0;
      breathe.value = 0.5;
      return;
    }

    drift.value = withRepeat(
      withTiming(1, {
        duration: 8200,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true,
    );

    rotation.value = withRepeat(
      withTiming(1, {
        duration: 24000,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      false,
    );

    breathe.value = withRepeat(
      withTiming(1, {
        duration: 5200,
        easing: Easing.inOut(Easing.sin),
        reduceMotion: ReduceMotion.System,
      }),
      -1,
      true,
    );

    return () => {
      cancelAnimation(drift);
      cancelAnimation(rotation);
      cancelAnimation(breathe);
    };
  }, [breathe, drift, reduceMotion, rotation]);

  const orbMotion = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(drift.value, [0, 1], [-13, 15]) },
      { translateY: interpolate(drift.value, [0, 1], [14, -13]) },
      { scale: interpolate(breathe.value, [0, 1], [0.94, 1.07]) },
    ],
  }));

  const ringMotion = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(drift.value, [0, 1], [11, -13]) },
      { rotate: `${interpolate(rotation.value, [0, 1], [-22, 22])}deg` },
    ],
  }));

  const capsuleMotion = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(drift.value, [0, 1], [8, -11]) },
      { rotate: `${interpolate(rotation.value, [0, 1], [10, -10])}deg` },
    ],
  }));

  return (
    <View pointerEvents="none" accessible={false} style={styles.ambientShapes}>
      <Animated.View
        style={[
          styles.ambientOrb,
          { backgroundColor: accent, opacity: dark ? 0.13 : 0.075 },
          orbMotion,
        ]}
      />
      <Animated.View
        style={[
          styles.ambientOrbSecondary,
          { backgroundColor: dark ? "#2C8A63" : "#B7D9C5", opacity: dark ? 0.09 : 0.22 },
          capsuleMotion,
        ]}
      />
      <Animated.View
        style={[
          styles.ambientRing,
          { borderColor: line, opacity: dark ? 0.7 : 0.8 },
          ringMotion,
        ]}
      />
      <Animated.View
        style={[
          styles.ambientRingInner,
          { borderColor: line, opacity: dark ? 0.4 : 0.5 },
          ringMotion,
        ]}
      />
      <Animated.View style={[styles.ambientCapsule, capsuleMotion, { backgroundColor: accent }]} />
      <Animated.View style={[styles.ambientSparkle, ringMotion]}>
        <Ionicons name="sparkles" size={18} color={accent} />
      </Animated.View>
    </View>
  );
}

function GoogleButton({
  busy,
  disabled,
  onPress,
  backgroundColor,
  borderColor,
  textColor,
}: {
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  backgroundColor: string;
  borderColor: string;
  textColor: string;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        onPressIn={() => {
          scale.value = withSpring(0.985, { damping: 16, stiffness: 260 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 14, stiffness: 220 });
        }}
        style={[
          styles.googleButton,
          {
            borderColor,
            backgroundColor,
            opacity: disabled && !busy ? 0.55 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={textColor} />
        ) : (
          <Ionicons name="logo-google" size={19} color={textColor} />
        )}
        <Text style={[styles.googleButtonText, { color: textColor }]}>
          {busy ? "Connecting to Google…" : "Continue with Google"}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export default function LoginScreen() {
  const b = useBrand();
  const insets = useSafeAreaInsets();
  const go = useTransitionNavigate();
  const keyboardVisible = useKeyboardVisible();
  const reduceMotion = useReducedMotion();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const emailError = !emailTouched
    ? undefined
    : !email.trim()
      ? "Enter your email address."
      : !EMAIL_PATTERN.test(email.trim())
        ? "Enter a valid email address."
        : undefined;

  const passwordError =
    passwordTouched && !password ? "Enter your password." : undefined;

  const busy = isSubmitting || isGoogleSubmitting;

  const handleBack = useCallback(() => go("/(auth)/welcome"), [go]);
  const handleRegister = useCallback(() => go("/(auth)/register"), [go]);

  const handleSubmit = useCallback(async () => {
    if (busy) return;

    setEmailTouched(true);
    setPasswordTouched(true);
    setFormError(undefined);

    if (!EMAIL_PATTERN.test(email.trim())) {
      emailRef.current?.focus();
      return;
    }

    if (!password) {
      passwordRef.current?.focus();
      return;
    }

    Keyboard.dismiss();
    setIsSubmitting(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message === "Invalid login credentials") {
          setFormError("Email or password is incorrect.");
        } else if (error.message === "Email not confirmed") {
          setFormError("Please confirm your email before signing in.");
        } else {
          setFormError(error.message);
        }
        return;
      }

      go("/(tabs)");
    } catch {
      setFormError("Unable to sign in right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }, [busy, email, go, password]);

  const handleGoogleSignIn = useCallback(async () => {
    if (busy) return;

    Keyboard.dismiss();
    setFormError(undefined);
    setIsGoogleSubmitting(true);

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: AUTH_CALLBACK_URL,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) {
        throw new Error("Could not start Google sign-in. Please try again.");
      }

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        AUTH_CALLBACK_URL,
      );

      if (result.type === "cancel" || result.type === "dismiss") return;

      if (result.type !== "success" || !result.url) {
        throw new Error("Google sign-in did not complete. Please try again.");
      }

      const callbackUrl = result.url;
      const parsed = Linking.parse(callbackUrl);
      const query = parsed.queryParams ?? {};

      const getValue = (value: unknown): string | undefined => {
        if (typeof value === "string") return value;
        if (Array.isArray(value) && typeof value[0] === "string") {
          return value[0];
        }
        return undefined;
      };

      const params = new URLSearchParams(callbackUrl.split("#")[1] ?? "");

      const authError =
        getValue(query.error_description) ??
        getValue(query.error) ??
        params.get("error_description") ??
        params.get("error");

      if (authError) throw new Error(authError);

      const code = getValue(query.code);

      if (code) {
        const { error: exchangeError } =
          await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } else {
        const accessToken = params.get("access_token");
        const refreshToken = params.get("refresh_token");

        if (!accessToken || !refreshToken) {
          throw new Error(
            "Google returned an incomplete sign-in response. Please try again.",
          );
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (sessionError) throw sessionError;
      }

      const { data: sessionData } = await supabase.auth.getSession();

      if (!sessionData.session) {
        throw new Error(
          "Sign-in completed without a saved session. Please try again.",
        );
      }

      go("/(tabs)");
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to sign in with Google. Please try again.",
      );
    } finally {
      setIsGoogleSubmitting(false);
    }
  }, [busy, go]);

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: b.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
    >
      <View
        pointerEvents="none"
        style={[
          styles.topGlow,
          { backgroundColor: MINT, opacity: b.dark ? 0.075 : 0.3 },
        ]}
      />
      <AmbientShapes dark={b.dark} accent={b.accent} line={b.line} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + spacing.md,
            paddingBottom: keyboardVisible
              ? spacing.lg
              : insets.bottom + spacing.xl,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(550)}
          style={styles.topBar}
        >
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back to welcome"
            hitSlop={12}
            style={({ pressed }) => [
              styles.back,
              { borderColor: b.line, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Ionicons name="chevron-back" size={20} color={b.ink} />
          </Pressable>

          <BrandLogo height={31} />

          <View style={styles.backSpacer} />
        </Animated.View>

        <Animated.View
          entering={
            reduceMotion
              ? undefined
              : FadeInDown.delay(70).duration(750).springify().damping(20)
          }
          style={styles.hero}
        >
          <View pointerEvents="none" style={styles.ringCorner}>
            <RotatingVitaRing size={116} />
          </View>

          <View
            style={[
              styles.eyebrow,
              { borderColor: b.line, backgroundColor: b.glassFill },
            ]}
          >
            <View style={[styles.eyebrowDot, { backgroundColor: b.accent }]} />
            <Text style={[styles.eyebrowText, { color: b.soft }]}>
              YOUR WELLNESS SPACE
            </Text>
          </View>

          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.2}
            style={[styles.title, { color: b.ink }]}
          >
            Good to{"\n"}
            <Text style={[styles.accent, { color: b.accent }]}>
              see you.
            </Text>
          </Text>

          <Text style={[styles.subtitle, { color: b.soft }]}>
            Pick up where you left off. Your wellbeing journey is waiting.
          </Text>

          <View style={styles.trustLine}>
            <View style={[styles.trustLineRule, { backgroundColor: b.accent }]} />
            <Text style={[styles.trustLineText, { color: b.soft }]}>
              A DAILY RECORD
            </Text>
          </View>
        </Animated.View>

        <Animated.View
          entering={
            reduceMotion
              ? undefined
              : FadeInUp.delay(180).duration(750).springify().damping(21)
          }
          style={[
            styles.form,
            {
              backgroundColor: b.glassFill,
              borderColor: b.glassBorder,
            },
          ]}
        >
          <View style={styles.formHeading}>
            <Text style={[styles.formTitle, { color: b.ink }]}>
              Welcome back
            </Text>
            <Text style={[styles.formSubtitle, { color: b.soft }]}>
              Sign in to continue your journey.
            </Text>
          </View>

          <TextField
            label="Email address"
            inputRef={emailRef}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setFormError(undefined);
            }}
            onBlur={() => setEmailTouched(true)}
            error={emailError}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <TextField
            label="Password"
            inputRef={passwordRef}
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setFormError(undefined);
            }}
            onBlur={() => setPasswordTouched(true)}
            error={passwordError}
            placeholder="Enter your password"
            secureTextEntry={!passwordVisible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            action={{
              label: passwordVisible ? "Hide" : "Show",
              accessibilityLabel: passwordVisible
                ? "Hide password"
                : "Show password",
              onPress: () => setPasswordVisible((previous) => !previous),
            }}
          />

          {formError ? (
            <Animated.View
              entering={reduceMotion ? undefined : FadeInDown.duration(220)}
              style={styles.messageRow}
            >
              <Ionicons
                name="alert-circle-outline"
                size={17}
                color={b.red}
              />
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[styles.message, { color: b.red }]}
              >
                {formError}
              </Text>
            </Animated.View>
          ) : null}

          <Button
            label={isSubmitting ? "Signing in…" : "Continue to Anthrop"}
            onPress={handleSubmit}
            loading={isSubmitting}
          />

          <View style={styles.separator}>
            <View style={[styles.separatorLine, { backgroundColor: b.line }]} />
            <Text style={[styles.separatorText, { color: b.soft }]}>
              OR
            </Text>
            <View style={[styles.separatorLine, { backgroundColor: b.line }]} />
          </View>

          <GoogleButton
            busy={isGoogleSubmitting}
            disabled={busy}
            onPress={handleGoogleSignIn}
            backgroundColor={b.field}
            borderColor={b.line}
            textColor={b.ink}
          />

          <View style={styles.note}>
            <Ionicons
              name="shield-checkmark-outline"
              size={16}
              color={b.accent}
            />
            <Text style={[styles.noteText, { color: b.soft }]}>
              Your health journey stays personal.
            </Text>
          </View>
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(380).duration(600)}
          style={styles.footer}
        >
          <TextLink
            prompt="New to Anthrop?"
            actionLabel="Create an account"
            onPress={handleRegister}
          />
          <Text style={[styles.footerCaption, { color: b.soft }]}>
            YOUR HEALTH. YOUR PACE.
          </Text>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },

  topGlow: {
    position: "absolute",
    top: -155,
    left: -125,
    width: 360,
    height: 360,
    borderRadius: 180,
  },

  ambientShapes: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
  },

  ambientOrb: {
    position: "absolute",
    top: 100,
    right: -105,
    width: 270,
    height: 270,
    borderRadius: 135,
  },

  ambientOrbSecondary: {
    position: "absolute",
    left: -105,
    bottom: 90,
    width: 220,
    height: 220,
    borderRadius: 110,
  },

  ambientRing: {
    position: "absolute",
    left: -105,
    bottom: 145,
    width: 270,
    height: 270,
    borderRadius: 135,
    borderWidth: 1,
  },

  ambientRingInner: {
    position: "absolute",
    left: -74,
    bottom: 176,
    width: 208,
    height: 208,
    borderRadius: 104,
    borderWidth: 1,
  },

  ambientCapsule: {
    position: "absolute",
    left: 32,
    top: 315,
    width: 48,
    height: 9,
    borderRadius: 8,
    opacity: 0.18,
  },

  ambientSparkle: {
    position: "absolute",
    right: 34,
    top: 160,
  },

  scrollContent: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: spacing.xxl,
  },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    marginBottom: spacing.xl,
  },

  back: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  backSpacer: {
    width: 44,
    height: 44,
  },

  hero: {
    position: "relative",
    marginBottom: spacing.xxl,
    paddingTop: spacing.xs,
  },

  eyebrow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: spacing.lg,
  },

  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  eyebrowText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.5,
  },

  ringCorner: {
    position: "absolute",
    right: -15,
    top: 8,
    opacity: 0.88,
  },

  title: {
    fontSize: 50,
    lineHeight: 53,
    fontWeight: "600",
    letterSpacing: -2.8,
  },

  accent: {
    fontFamily: SERIF,
    fontStyle: "italic",
    fontWeight: "400",
    letterSpacing: -1.8,
  },

  subtitle: {
    fontSize: 15,
    lineHeight: 23,
    marginTop: spacing.md,
    maxWidth: 310,
  },

  trustLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: spacing.lg,
  },

  trustLineRule: {
    width: 23,
    height: 1,
    opacity: 0.8,
  },

  trustLineText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.8,
  },

  form: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 28,
    shadowColor: "#10241D",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.1,
    shadowRadius: 28,
    elevation: 4,
  },

  formHeading: {
    gap: 4,
    marginBottom: spacing.xs,
  },

  formTitle: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "600",
    letterSpacing: -0.5,
  },

  formSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },

  messageRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },

  message: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },

  separator: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },

  separatorLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },

  separatorText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.7,
  },

  googleButton: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: spacing.lg,
  },

  googleButtonText: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: -0.1,
  },

  note: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: spacing.xs,
  },

  noteText: {
    fontSize: 12,
  },

  footer: {
    alignItems: "center",
    marginTop: spacing.xl,
    paddingBottom: spacing.sm,
  },

  footerCaption: {
    marginTop: spacing.md,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.8,
    opacity: 0.7,
  },
});
