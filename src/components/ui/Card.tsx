
import React, { memo } from "react";
import {
  StyleSheet,
  View,
  type ViewProps,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../../theme/ThemeProvider";
import {
  borderWidth,
  radius,
  spacing,
} from "../../theme/spacing";

export interface CardProps extends ViewProps {
  /** More opaque fill for surfaces over scrolling content. */
  strong?: boolean;
}

/**
 * Premium Vīta glass surface.
 *
 * Features:
 * - Layered translucent gradient
 * - Refined glass border
 * - Soft upper-edge reflection
 * - Ambient emerald illumination
 * - Lightweight native Views (no blur dependency)
 *
 * All standard ViewProps and the existing `strong` prop are preserved.
 */
function CardComponent({
  children,
  style,
  strong = false,
  ...props
}: CardProps) {
  const { colors, resolvedMode } = useTheme();

  const isDark = resolvedMode === "dark";

  return (
    <View
      {...props}
      style={[
        styles.card,
        {
          backgroundColor: strong
            ? colors.glassFillStrong
            : colors.glassFill,
          borderColor: colors.glassBorder,
        },
        style,
      ]}
    >
      {/* Main glass gradient */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          colors.glassGradientStart,
          colors.glassGradientEnd,
          "transparent",
        ]}
        locations={[0, 0.52, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.backgroundGradient}
      />

      {/* Soft ambient color wash */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          isDark
            ? "rgba(69,240,172,0.075)"
            : "rgba(19,166,107,0.045)",
          "transparent",
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.ambientGradient}
      />

      {/* Top reflective edge */}
      <View
        pointerEvents="none"
        style={[
          styles.topHighlight,
          {
            backgroundColor: colors.glassHighlight,
          },
        ]}
      />

      {/* Subtle inner border */}
      <View
        pointerEvents="none"
        style={[
          styles.innerBorder,
          {
            borderColor: isDark
              ? "rgba(255,255,255,0.035)"
              : "rgba(255,255,255,0.65)",
          },
        ]}
      />

      {/* Actual card content */}
      <View style={styles.content}>
        {children}
      </View>
    </View>
  );
}

const Card = memo(CardComponent);

Card.displayName = "Card";

export default Card;

const styles = StyleSheet.create({
  card: {
    position: "relative",
    borderRadius: radius.card,
    borderWidth: borderWidth.thin,
    padding: spacing.xl,
    overflow: "hidden",
  },

  backgroundGradient: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card,
  },

  ambientGradient: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card,
  },

  topHighlight: {
    position: "absolute",
    top: 0,
    left: radius.card,
    right: radius.card,
    height: 1,
    opacity: 0.8,
  },

  innerBorder: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.card - 1,
    borderWidth: StyleSheet.hairlineWidth,
  },

  content: {
    position: "relative",
    zIndex: 1,
  },
});
