import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { supabase } from "../../src/lib/supabase";
import { AuthLayout, FormMessage } from "../../src/components/auth/Authlayout";
import { useAuthTheme } from "../../src/components/auth/Auththeme";
import { useTransitionNavigate } from "../../src/components/navigation/Transitionprovider";
import { Button } from "../../src/components/ui/Button";
import { TextField } from "../../src/components/ui/TextField";
import { TextLink } from "../../src/components/ui/TextLink";
import { spacing } from "../../src/theme/spacing";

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

// Space kept above a focused field when auto-scrolling it into view.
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

export default function RegisterScreen() {
  const t = useAuthTheme();
  const go = useTransitionNavigate();

  const [values, setValues] = useState<FormValues>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();
  const [confirmationEmail, setConfirmationEmail] = useState<
    string | undefined
  >();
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

  // Stable object so callbacks that use it don't need it as a dependency.
  const inputRefs = useMemo(
    () => ({
      fullName: fullNameRef,
      email: emailRef,
      password: passwordRef,
      confirmPassword: confirmPasswordRef,
    }),
    [],
  );

  // Don't fire a pending scroll after the screen is gone.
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

  // Scrolls a focused field into the visible area above the keyboard.
  // Slight delay lets the keyboard/avoiding view finish resizing first.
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
      Platform.OS === "ios" ? 60 : 160,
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

  if (confirmationEmail) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`We sent a confirmation link to ${confirmationEmail}. Open it to activate your account, then sign in.`}
        onBack={() => setConfirmationEmail(undefined)}
      >
        <View style={styles.form}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: t.surface, borderColor: t.border },
            ]}
          >
            <Ionicons name="mail-outline" size={26} color={t.primary} />
          </View>

          <Button label="Go to sign in" onPress={handleSignIn} />
          <Button
            label="Use a different email"
            variant="ghost"
            onPress={() => setConfirmationEmail(undefined)}
          />
        </View>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Enter your details to get started."
      onBack={handleBack}
      scrollRef={scrollRef}
    >
      <View
        style={styles.form}
        onLayout={(event) => {
          formY.current = event.nativeEvent.layout.y;
        }}
      >
        <View onLayout={trackFieldLayout("fullName")}>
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
        </View>

        <View onLayout={trackFieldLayout("email")}>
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
        </View>

        <View onLayout={trackFieldLayout("password")}>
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
              accessibilityLabel: passwordVisible
                ? "Hide passwords"
                : "Show passwords",
              onPress: () => setPasswordVisible((previous) => !previous),
            }}
          />
        </View>

        <View onLayout={trackFieldLayout("confirmPassword")}>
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
        </View>

        {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}

        <Button
          label={isSubmitting ? "Creating account…" : "Create account"}
          onPress={handleSubmit}
          loading={isSubmitting}
        />
      </View>

      <View style={styles.footer}>
        <TextLink
          prompt="Already have an account?"
          actionLabel="Sign in"
          onPress={handleSignIn}
        />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    alignItems: "center",
    marginTop: spacing.xxl,
  },
});