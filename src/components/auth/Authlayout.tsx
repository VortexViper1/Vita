import { Ionicons } from "@expo/vector-icons";
import React, { RefObject, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSubscription = Keyboard.addListener(showEvent, () => {
      setVisible(true);
    });
    const hideSubscription = Keyboard.addListener(hideEvent, () => {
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

  const headerProgress = useRef(new Animated.Value(0)).current;
  const ambientProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.timing(headerProgress, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    const ambient = Animated.loop(
      Animated.sequence([
        Animated.timing(ambientProgress, {
          toValue: 1,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(ambientProgress, {
          toValue: 0,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    entrance.start();
    ambient.start();

    return () => {
      entrance.stop();
      ambient.stop();
    };
  }, [ambientProgress, headerProgress]);

  const headerStyle = {
    opacity: headerProgress,
    transform: [
      {
        translateY: headerProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };

  const ambientStyle = {
    transform: [
      {
        translateY: ambientProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, -12],
        }),
      },
      {
        scale: ambientProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.96, 1.04],
        }),
      },
    ],
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: t.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.backgroundDecor} pointerEvents="none">
        <Animated.View
          style={[
            styles.ambientOrb,
            { backgroundColor: withAlpha(t.primary, t.dark ? 0.12 : 0.075) },
            ambientStyle,
          ]}
        />
        <View
          style={[
            styles.ambientOrbSmall,
            { backgroundColor: withAlpha(t.primary, t.dark ? 0.055 : 0.04) },
          ]}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + spacing.sm,
            paddingBottom: keyboardVisible
              ? spacing.xl
              : insets.bottom + spacing.xl,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      >
        <Animated.View style={[styles.topBar, headerStyle]}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              style={({ pressed }) => [
                styles.back,
                {
                  backgroundColor: withAlpha(t.surface, t.dark ? 0.88 : 0.82),
                  borderColor: t.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="chevron-back" size={21} color={t.text} />
            </Pressable>
          ) : (
            <View style={styles.backPlaceholder} />
          )}

          <BrandLogo height={29} />

          <View style={styles.backPlaceholder} />
        </Animated.View>

        <Animated.View style={[styles.header, headerStyle]}>
          <View style={styles.eyebrow}>
            <View
              style={[
                styles.eyebrowDot,
                { backgroundColor: t.primary },
              ]}
            />
            <Text style={[styles.eyebrowText, { color: t.textSecondary }]}>
              ANTHROP  ·  A DAILY RECORD
            </Text>
          </View>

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
        </Animated.View>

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
      style={[
        styles.message,
        {
          backgroundColor: withAlpha(color, t.dark ? 0.13 : 0.09),
          borderColor: withAlpha(color, t.dark ? 0.3 : 0.22),
        },
      ]}
    >
      <View
        style={[
          styles.messageIconWrap,
          { backgroundColor: withAlpha(color, 0.12) },
        ]}
      >
        <Ionicons
          name={
            tone === "error"
              ? "alert-circle-outline"
              : "checkmark-circle-outline"
          }
          size={17}
          color={color}
        />
      </View>
      <Text style={[styles.messageText, { color: t.text }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backgroundDecor: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
  },
  ambientOrb: {
    position: "absolute",
    top: 95,
    right: -105,
    width: 270,
    height: 270,
    borderRadius: 135,
  },
  ambientOrbSmall: {
    position: "absolute",
    top: 330,
    left: -125,
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xxl,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: BACK_SIZE,
    marginBottom: spacing.xxl,
  },
  back: {
    width: BACK_SIZE,
    height: BACK_SIZE,
    marginLeft: -8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  backPlaceholder: {
    width: BACK_SIZE,
    height: BACK_SIZE,
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.96 }],
  },
  header: {
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 3,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  eyebrowText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.25,
  },
  title: {
    fontSize: 31,
    lineHeight: 37,
    fontWeight: "700",
    letterSpacing: -0.9,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 22,
    maxWidth: 360,
  },
  message: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 4,
  },
  messageIconWrap: {
    width: 29,
    height: 29,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  messageText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "500",
  },
});
