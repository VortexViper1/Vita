import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import Animated, {
  FadeIn,
  FadeInDown,
  FadeInUp,
  ReduceMotion,
  useReducedMotion,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { supabase } from "../../src/lib/supabase";
import { AuthLayout, FormMessage } from "../../src/components/auth/Authlayout";
import { useAuthTheme } from "../../src/components/auth/Auththeme";
import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";
import { Button } from "../../src/components/ui/Button";
import { TextField } from "../../src/components/ui/TextField";
import { TextLink } from "../../src/components/ui/TextLink";
import { spacing, radius } from "../../src/theme/spacing";
import { useTheme } from "../../src/theme/ThemeProvider";

type FormField = "fullName" | "email" | "password" | "confirmPassword";
type FormValues = Record<FormField, string>;
type FormErrors = Partial<Record<FormField, string>>;

const MIN_PASSWORD_LENGTH = 8;
const FIELD_ORDER: FormField[] = [
  "fullName",
  "email",
  "password",
  "confirmPassword",
];

const FOCUS_TOP_OFFSET = 120;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Must be in Supabase → Auth → URL Configuration → Redirect URLs.
const EMAIL_REDIRECT_URL = "healthtracker://auth/callback";

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};

  if (!values.fullName.trim()) {
    errors.fullName = "Enter your full name.";
  } else if (values.fullName.trim().length < 2) {
    errors.fullName = "Name must be at least 2 characters.";
  }

  if (!values.email.trim()) {
    errors.email = "Enter your email address.";
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.password) {
    errors.password = "Enter a password.";
  } else if (values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Confirm your password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

function getPasswordStrength(password: string) {
  if (!password) return { score: 0, label: "", color: "transparent" };

  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 2) {
    return { score: Math.max(1, score), label: "Could be stronger", color: "#D99A52" };
  }
  if (score <= 3) {
    return { score, label: "Good password", color: "#72B88F" };
  }
  return { score, label: "Strong password", color: "#37B982" };
}

function PasswordStrength({
  password,
  mutedColor,
}: {
  password: string;
  mutedColor: string;
}) {
  const strength = getPasswordStrength(password);
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const next = strength.score / 5;
    progress.value = reduceMotion
      ? next
      : withTiming(next, {
          duration: 280,
          reduceMotion: ReduceMotion.System,
        });
  }, [progress, reduceMotion, strength.score]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  if (!password) return null;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(180)}
      style={styles.strengthWrap}
      accessibilityLabel={`Password strength: ${strength.label}`}
    >
      <View style={styles.strengthTrack}>
        <Animated.View
          style={[
            styles.strengthFill,
            { backgroundColor: strength.color },
            fillStyle,
          ]}
        />
      </View>
      <Text style={[styles.strengthLabel, { color: strength.color }]}>
        {strength.label}
      </Text>
      <Text style={[styles.strengthHint, { color: mutedColor }]}>
        Use a mix of letters, numbers and symbols.
      </Text>
    </Animated.View>
  );
}

export default function RegisterScreen() {
  const t = useAuthTheme();
  const { colors } = useTheme();
  const go = useTransitionNavigate();
  const reduceMotion = useReducedMotion();

  const [values, setValues] = useState<FormValues>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();
  const [confirmationEmail, setConfirmationEmail] = useState<string | undefined>();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<FormField, boolean>>({
    fullName: false,
    email: false,
    password: false,
    confirmPassword: false,
  });

  const scrollRef = useRef<ScrollView>(null);
  const formY = useRef(0);
  const fieldY = useRef<Partial<Record<FormField, number>>>({});
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fullNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);

  const inputRefs = useMemo(
    () => ({
      fullName: fullNameRef,
      email: emailRef,
      password: passwordRef,
      confirmPassword: confirmPasswordRef,
    }),
    [],
  );

  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current);
    },
    [],
  );

  const errors = useMemo(() => validate(values), [values]);

  const visibleError = (field: FormField) =>
    touched[field] || hasSubmitted ? errors[field] : undefined;

  const markTouched = useCallback((field: FormField) => {
    setTouched((previous) => ({ ...previous, [field]: true }));
  }, []);

  const updateField = useCallback((field: FormField, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setFormError(undefined);
  }, []);

  const trackFieldLayout = useCallback(
    (field: FormField) => (event: LayoutChangeEvent) => {
      fieldY.current[field] = event.nativeEvent.layout.y;
    },
    [],
  );

  const scrollToField = useCallback((field: FormField) => {
    if (scrollTimer.current) clearTimeout(scrollTimer.current);

    scrollTimer.current = setTimeout(
      () => {
        const y = formY.current + (fieldY.current[field] ?? 0);
        scrollRef.current?.scrollTo({
          y: Math.max(0, y - FOCUS_TOP_OFFSET),
          animated: true,
        });
      },
      Platform.OS === "ios" ? 70 : 170,
    );
  }, []);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;

    setHasSubmitted(true);
    setFormError(undefined);

    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);

    if (firstInvalid) {
      inputRefs[firstInvalid].current?.focus();
      return;
    }

    Keyboard.dismiss();
    setIsSubmitting(true);

    try {
      const email = values.email.trim();

      const { data, error } = await supabase.auth.signUp({
        email,
        password: values.password,
        options: {
          data: {
            full_name: values.fullName.trim(),
          },
          emailRedirectTo: EMAIL_REDIRECT_URL,
        },
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      if (data.session) {
        // AuthGate will also observe the session change.
        go("/(tabs)");
      } else {
        setConfirmationEmail(email);
      }
    } catch {
      setFormError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }, [errors, go, inputRefs, isSubmitting, values]);

  const handleBack = useCallback(() => go("/(auth)/welcome"), [go]);
  const handleSignIn = useCallback(() => go("/(auth)/login"), [go]);

  const formSurface = {
    backgroundColor: t.surface,
    borderColor: t.border,
  };

  if (confirmationEmail) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`We sent a confirmation link to ${confirmationEmail}. Open it to activate your account, then sign in.`}
        onBack={() => setConfirmationEmail(undefined)}
      >
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(100).duration(620)}
          style={[styles.form, formSurface]}
        >
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(500)}
            style={[
              styles.successBadge,
              { backgroundColor: t.surface, borderColor: t.border },
            ]}
          >
            <Ionicons name="mail-open-outline" size={27} color={t.primary} />
          </Animated.View>

          <Text style={[styles.successTitle, { color: colors.text }]}>
            One last step.
          </Text>
          <Text style={[styles.successCopy, { color: colors.textSecondary }]}>
            Confirm your email address to finish creating your Anthrop account.
          </Text>

          <View style={[styles.emailPill, { borderColor: t.border }]}>
            <Ionicons name="mail-outline" size={16} color={t.primary} />
            <Text style={[styles.emailText, { color: colors.text }]} numberOfLines={2}>
              {confirmationEmail}
            </Text>
          </View>

          <Button label="Go to sign in" onPress={handleSignIn} />
          <Button
            label="Use a different email"
            variant="ghost"
            onPress={() => setConfirmationEmail(undefined)}
          />
        </Animated.View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="A more thoughtful way to understand your wellbeing."
      onBack={handleBack}
      scrollRef={scrollRef}
    >
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(110).duration(700).springify().damping(20)}
        style={[styles.form, formSurface]}
        onLayout={(event) => {
          formY.current = event.nativeEvent.layout.y;
        }}
      >
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(170).duration(500)}
          style={styles.formKicker}
        >
          <View style={[styles.kickerIcon, { borderColor: t.border, backgroundColor: t.surface }]}>
            <Ionicons name="leaf-outline" size={15} color={t.primary} />
          </View>
          <Text style={[styles.kickerText, { color: t.primary }]}>
            A DAILY RECORD
          </Text>
        </Animated.View>

        <View style={styles.formIntro}>
          <Text style={[styles.formTitle, { color: colors.text }]}>
            Begin with you.
          </Text>
          <Text style={[styles.formSubtitle, { color: colors.textSecondary }]}>
            Your personal space for everyday health.
          </Text>
        </View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(210).duration(480)}
          onLayout={trackFieldLayout("fullName")}
        >
          <TextField
            label="Full name"
            inputRef={fullNameRef}
            value={values.fullName}
            onChangeText={(value) => updateField("fullName", value)}
            onFocus={() => scrollToField("fullName")}
            onBlur={() => markTouched("fullName")}
            error={visibleError("fullName")}
            placeholder="Your full name"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(260).duration(480)}
          onLayout={trackFieldLayout("email")}
        >
          <TextField
            label="Email address"
            inputRef={emailRef}
            value={values.email}
            onChangeText={(value) => updateField("email", value)}
            onFocus={() => scrollToField("email")}
            onBlur={() => markTouched("email")}
            error={visibleError("email")}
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
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(310).duration(480)}
          onLayout={trackFieldLayout("password")}
        >
          <TextField
            label="Password"
            inputRef={passwordRef}
            value={values.password}
            onChangeText={(value) => updateField("password", value)}
            onFocus={() => scrollToField("password")}
            onBlur={() => markTouched("password")}
            error={visibleError("password")}
            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
            placeholder="Create a password"
            secureTextEntry={!passwordVisible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            action={{
              label: passwordVisible ? "Hide" : "Show",
              accessibilityLabel: passwordVisible ? "Hide passwords" : "Show passwords",
              onPress: () => setPasswordVisible((previous) => !previous),
            }}
          />
          <PasswordStrength password={values.password} mutedColor={colors.textSecondary} />
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInUp.delay(360).duration(480)}
          onLayout={trackFieldLayout("confirmPassword")}
        >
          <TextField
            label="Confirm password"
            inputRef={confirmPasswordRef}
            value={values.confirmPassword}
            onChangeText={(value) => updateField("confirmPassword", value)}
            onFocus={() => scrollToField("confirmPassword")}
            onBlur={() => markTouched("confirmPassword")}
            error={visibleError("confirmPassword")}
            placeholder="Re-enter your password"
            secureTextEntry={!passwordVisible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
          />
          {values.confirmPassword.length > 0 &&
          values.confirmPassword === values.password ? (
            <Animated.View
              entering={reduceMotion ? undefined : FadeIn.duration(180)}
              style={styles.matchHint}
            >
              <Ionicons name="checkmark-circle" size={15} color={t.primary} />
              <Text style={[styles.matchText, { color: t.primary }]}>
                Passwords match
              </Text>
            </Animated.View>
          ) : null}
        </Animated.View>

        {formError ? (
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)}>
            <FormMessage tone="error">{formError}</FormMessage>
          </Animated.View>
        ) : null}

        <View style={styles.submitArea}>
          <Button
            label={isSubmitting ? "Creating account…" : "Create account"}
            onPress={handleSubmit}
            loading={isSubmitting}
          />
          <View style={styles.privacyNote}>
            <Ionicons name="shield-checkmark-outline" size={15} color={t.primary} />
            <Text style={[styles.privacyText, { color: colors.textSecondary }]}>
              Your health journey stays personal.
            </Text>
          </View>
        </View>
      </Animated.View>

      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(440).duration(540)}
        style={styles.footer}
      >
        <TextLink
          prompt="Already have an account?"
          actionLabel="Sign in"
          onPress={handleSignIn}
        />
        <Text style={[styles.footerCaption, { color: colors.textSecondary }]}>
          YOUR HEALTH. YOUR PACE.
        </Text>
      </Animated.View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 28,
    shadowColor: "#10241D",
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.09,
    shadowRadius: 26,
    elevation: 4,
  },

  formKicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },

  kickerIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },

  kickerText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.7,
  },

  formIntro: {
    gap: 4,
    marginBottom: spacing.xs,
  },

  formTitle: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "600",
    letterSpacing: -0.7,
  },

  formSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },

  strengthWrap: {
    gap: 6,
    paddingTop: 7,
    paddingBottom: 2,
  },

  strengthTrack: {
    height: 4,
    width: "100%",
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: "rgba(128,145,135,0.2)",
  },

  strengthFill: {
    height: "100%",
    borderRadius: radius.pill,
  },

  strengthLabel: {
    fontSize: 11,
    fontWeight: "600",
  },

  strengthHint: {
    fontSize: 11,
    lineHeight: 16,
  },

  matchHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 5,
  },

  matchText: {
    fontSize: 11,
    fontWeight: "600",
  },

  submitArea: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },

  privacyNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  privacyText: {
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
    opacity: 0.72,
  },

  successBadge: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: spacing.sm,
  },

  successTitle: {
    textAlign: "center",
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "600",
    letterSpacing: -0.7,
  },

  successCopy: {
    textAlign: "center",
    fontSize: 13,
    lineHeight: 20,
  },

  emailPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: spacing.md,
  },

  emailText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "500",
  },
});
