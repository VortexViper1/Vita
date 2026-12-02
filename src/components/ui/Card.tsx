import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View, ViewProps } from "react-native";

import { useTheme } from "../../theme/ThemeProvider";
import { borderWidth, radius, spacing } from "../../theme/spacing";

export interface CardProps extends ViewProps {
  /** More opaque fill, for surfaces that sit over scrolling content. */
  strong?: boolean;
}

/**
 * Glass surface: translucent emerald fill, diagonal gradient, 1px border and
 * a faint top highlight. No blur, so it stays cheap on Android.
 */
export default function Card({
  children,
  style,
  strong = false,
  ...props
}: CardProps) {
  const { colors } = useTheme();

  return (
    <View
      {...props}
      style={[
        styles.card,
        {
          backgroundColor: strong ? colors.glassFillStrong : colors.glassFill,
          borderColor: colors.glassBorder,
        },
        style,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[colors.glassGradientStart, colors.glassGradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[styles.highlight, { backgroundColor: colors.glassHighlight }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: borderWidth.thin,
    padding: spacing.xl,
    overflow: "hidden",
  },
  highlight: {
    position: "absolute",
    top: 0,
    left: radius.card,
    right: radius.card,
    height: 1,
  },
});