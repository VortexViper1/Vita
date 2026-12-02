import { Ionicons } from "@expo/vector-icons";
import React, { RefObject, useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandLogo } from "../../theme/Brandlogo";
import { spacing } from "../../theme/spacing";
import { useAuthTheme, withAlpha } from "./Auththeme";

const BACK_SIZE = 44;

function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => {
      setVisible(true);
    });
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
      setVisible(false);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  return visible;
}

type AuthLayoutProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  /** Lets a screen scroll a focused field into view. */
  scrollRef?: RefObject<ScrollView | null>;
  /**
   * Rendered directly inside the scroll content (after the header), so a
   * child's onLayout `y` is relative to the scroll content.
   */
  children: React.ReactNode;
};

export function AuthLayout({
  title,
  subtitle,
  onBack,
  scrollRef,
  children,
}: AuthLayoutProps) {
  const t = useAuthTheme();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: t.background }]}
      // "padding" on both platforms: Android is edge-to-edge on current Expo.
      behavior="padding"
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            // The keyboard already covers the bottom inset while open.
            paddingBottom: keyboardVisible
              ? spacing.xl
              : insets.bottom + spacing.xl,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              style={styles.back}
            >
              <Ionicons name="chevron-back" size={24} color={t.text} />
            </Pressable>
          ) : (
            <View style={styles.back} />
          )}

          <BrandLogo height={26} />

          <View style={styles.back} />
        </View>

        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            style={[styles.title, { color: t.text }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: t.textSecondary }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Inline status line for errors and confirmations. */
export function FormMessage({
  tone,
  children,
}: {
  tone: "error" | "info";
  children: React.ReactNode;
}) {
  const t = useAuthTheme();
  const color = tone === "error" ? t.danger : t.primary;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.message, { backgroundColor: withAlpha(color, 0.1) }]}
    >
      <Ionicons
        name={tone === "error" ? "alert-circle-outline" : "checkmark-circle-outline"}
        size={18}
        color={color}
        style={styles.messageIcon}
      />
      <Text style={[styles.messageText, { color: t.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xxl,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: BACK_SIZE,
    marginBottom: spacing.xxl,
  },
  back: {
    width: BACK_SIZE,
    height: BACK_SIZE,
    marginLeft: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
  },
  message: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  messageIcon: { marginRight: 8, marginTop: 1 },
  messageText: { flex: 1, fontSize: 14, lineHeight: 20 },
});