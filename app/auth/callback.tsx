import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Button } from "../../src/components/ui/Button";
import { supabase } from "../../src/lib/supabase";
import { useSemanticColors } from "../../src/theme/semantic";
import { spacing } from "../../src/theme/spacing";

type Status = "loading" | "success" | "error";

// Must match emailRedirectTo in register.tsx and Supabase → Redirect URLs.
const CALLBACK_PREFIX = "healthtracker://auth/callback";
const WAIT_FOR_LINK_MS = 10000;

type CallbackInput = {
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  errorText?: string;
};

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const asString = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : undefined;

export default function AuthCallbackScreen() {
  const router = useRouter();
  const t = useSemanticColors();
  const params = useLocalSearchParams<{
    code?: string | string[];
    error?: string | string[];
    error_description?: string | string[];
  }>();

  const handled = useRef(false);
  const mounted = useRef(true);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [status, setStatus] = useState<Status>("loading");
  const [detail, setDetail] = useState<string | undefined>();

  const fail = useCallback((text: string) => {
    handled.current = true;
    if (!mounted.current) return;
    setStatus("error");
    setDetail(text);
  }, []);

  const complete = useCallback(
    async (input: CallbackInput) => {
      if (handled.current) return;
      handled.current = true;

      try {
        if (input.errorText) throw new Error(input.errorText);

        if (input.code) {
  console.log("Email callback: code received");

  const result = await Promise.race([
    supabase.auth.exchangeCodeForSession(input.code),
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("Verification timed out. Check your network and Supabase configuration.")),
        15000,
      ),
    ),
  ]);

  console.log("Email callback: exchange completed");

  if (result.error) throw result.error;
}else if (input.accessToken && input.refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: input.accessToken,
            refresh_token: input.refreshToken,
          });
          if (error) throw error;
        } else {
          throw new Error(
            "This verification link is incomplete. Please request a new email.",
          );
        }

        if (!mounted.current) return;
        setStatus("success");
        setDetail(undefined);

        redirectTimer.current = setTimeout(() => {
          if (mounted.current) router.replace("/(tabs)");
        }, 700);
      } catch (error) {
        if (!mounted.current) return;
        setStatus("error");
        setDetail(
          error instanceof Error
            ? error.message
            : "Verification failed. Please request a new email.",
        );
      }
    },
    [router],
  );

  // 1) Route params. Expo Router passes ?code=… on cold AND warm starts.
  const code = first(params.code);
  const paramError = first(params.error_description) ?? first(params.error);

  useEffect(() => {
    if (code || paramError) void complete({ code, errorText: paramError });
  }, [code, paramError, complete]);

  // 2) Raw URL. Needed for #access_token=… links, which the router can't see.
  useEffect(() => {
    mounted.current = true;

    const fromUrl = (url: string | null) => {
      if (!url || handled.current || !url.startsWith(CALLBACK_PREFIX)) return;

      const query = Linking.parse(url).queryParams ?? {};
      const hash = new URLSearchParams(url.split("#")[1] ?? "");

      const input: CallbackInput = {
        code: asString(query.code),
        errorText:
          asString(query.error_description) ??
          asString(query.error) ??
          hash.get("error_description") ??
          undefined,
        accessToken: hash.get("access_token") ?? undefined,
        refreshToken: hash.get("refresh_token") ?? undefined,
      };

      if (
        input.code ||
        input.errorText ||
        (input.accessToken && input.refreshToken)
      ) {
        void complete(input);
      }
    };

    const subscription = Linking.addEventListener("url", ({ url }) =>
      fromUrl(url),
    );
    void Linking.getInitialURL().then(fromUrl);

    // Never spin forever if no usable link shows up.
    const timeout = setTimeout(() => {
      if (!handled.current) {
        fail(
          "We couldn't find a verification link. Open the link from your email again.",
        );
      }
    }, WAIT_FOR_LINK_MS);

    return () => {
      mounted.current = false;
      subscription.remove();
      clearTimeout(timeout);
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    };
  }, [complete, fail]);

  const title =
    status === "loading"
      ? "Verifying your email"
      : status === "success"
        ? "Email verified"
        : "We couldn't verify your email";

  const body =
    status === "loading"
      ? "This only takes a moment."
      : status === "success"
        ? "Opening Anthrop…"
        : detail;

  return (
    <View style={[styles.screen, { backgroundColor: t.background }]}>
      {status === "loading" ? (
        <ActivityIndicator size="large" color={t.primary} />
      ) : (
        <Ionicons
          name={
            status === "success"
              ? "checkmark-circle-outline"
              : "alert-circle-outline"
          }
          size={56}
          color={status === "success" ? t.primary : t.danger}
        />
      )}

      <Text
        accessibilityRole="header"
        accessibilityLiveRegion="polite"
        style={[styles.title, { color: t.text }]}
      >
        {title}
      </Text>

      {body ? (
        <Text style={[styles.body, { color: t.textSecondary }]}>{body}</Text>
      ) : null}

      {status === "error" ? (
        <View style={styles.action}>
          <Button
            label="Back to sign in"
            onPress={() => router.replace("/(auth)/login")}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xxl,
    gap: spacing.md,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600",
    textAlign: "center",
    marginTop: spacing.sm,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    maxWidth: 320,
  },
  action: {
    alignSelf: "stretch",
    marginTop: spacing.lg,
  },
});