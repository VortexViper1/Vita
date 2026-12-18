
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { radius, spacing } from "../../theme/spacing";
import { useTheme } from "../../theme/ThemeProvider";
import { typography } from "../../theme/typography";

export type StackItem = {
  title: string;
  subtitle?: string;
  image?: ImageSourcePropType;
};

type Props = {
  items: StackItem[];
  size: number;
  renderPhoto?: (index: number) => React.ReactNode;
  onChange?: (index: number) => void;
};

const VISIBLE = 3;

const PRESS_SPRING = {
  damping: 17,
  stiffness: 220,
  mass: 0.75,
};

const ORBIT = {
  x: 23,
  y: 13,
  rotation: 7,
};

interface StackCardProps {
  depth: number;
  size: number;
  item: StackItem;
  photo?: React.ReactNode;
  index: number;
  reduceMotion: boolean;
}

function StackCard({
  depth,
  size,
  item,
  photo,
  index,
  reduceMotion,
}: StackCardProps) {
  const { colors, resolvedMode } = useTheme();

  const orbitDepth = useSharedValue(depth);
  const float = useSharedValue(0);

  const isDark = resolvedMode === "dark";
  const isFront = depth === 0;
  const accent = colors.green;

  const orbitX = Math.min(ORBIT.x, size * 0.075);
  const orbitY = Math.min(ORBIT.y, size * 0.045);

  useEffect(() => {
    if (reduceMotion) {
      orbitDepth.value = depth;
      return;
    }

    orbitDepth.value = withSpring(depth, {
      damping: 19,
      stiffness: 105,
      mass: 0.85,
      overshootClamping: false,
    });
  }, [depth, orbitDepth, reduceMotion]);

  useEffect(() => {
    cancelAnimation(float);

    if (reduceMotion || depth !== 0) {
      float.value = withTiming(0, { duration: 250 });
      return;
    }

    float.value = withRepeat(
      withTiming(1, {
        duration: 2600,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );

    return () => cancelAnimation(float);
  }, [depth, float, reduceMotion]);

  useEffect(() => {
    return () => {
      cancelAnimation(orbitDepth);
      cancelAnimation(float);
    };
  }, [orbitDepth, float]);

  const animatedStyle = useAnimatedStyle(() => {
    const d = orbitDepth.value;

    const x = interpolate(
      d,
      [0, 1, 2],
      [0, orbitX, -orbitX],
      Extrapolation.CLAMP,
    );

    const y = interpolate(
      d,
      [0, 1, 2],
      [0, orbitY, orbitY * 2],
      Extrapolation.CLAMP,
    );

    const rotation = interpolate(
      d,
      [0, 1, 2],
      [0, ORBIT.rotation, -ORBIT.rotation],
      Extrapolation.CLAMP,
    );

    const scale = interpolate(
      d,
      [0, 1, 2],
      [1, 0.925, 0.85],
      Extrapolation.CLAMP,
    );

    const opacity = interpolate(
      d,
      [0, 1, 2],
      [1, 0.9, 0.72],
      Extrapolation.CLAMP,
    );

    return {
      opacity,
      zIndex: Math.round(100 - d * 10),
      transform: [
        { translateX: x },
        { translateY: y - (d < 0.1 ? float.value * 4 : 0) },
        { scale },
        { rotate: `${rotation}deg` },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.card,
        {
          width: size,
          height: size,
          borderRadius: radius.card,
          borderColor: isFront ? colors.glassBorder : colors.border,
          shadowColor: isDark ? accent : colors.greenDeep,
        },
        animatedStyle,
      ]}
    >
      <LinearGradient
        colors={[
          colors.surfaceAlt,
          colors.surfaceMuted,
          colors.backgroundRaised,
        ]}
        start={{ x: 0.08, y: 0 }}
        end={{ x: 0.92, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {photo}

      {item.image ? (
        <Image
          source={item.image}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessible={false}
        />
      ) : null}

      <LinearGradient
        pointerEvents="none"
        colors={[
          "rgba(0,0,0,0.00)",
          "rgba(0,0,0,0.10)",
          "rgba(0,0,0,0.80)",
        ]}
        locations={[0, 0.47, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <LinearGradient
        pointerEvents="none"
        colors={[
          "rgba(255,255,255,0.15)",
          "rgba(255,255,255,0.035)",
          "transparent",
        ]}
        locations={[0, 0.48, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.reflection}
      />

      <View
        pointerEvents="none"
        style={[
          styles.cardBadge,
          {
            backgroundColor: "rgba(7,20,16,0.58)",
            borderColor: "rgba(255,255,255,0.20)",
          },
        ]}
      >
        <View
          style={[
            styles.badgeDot,
            {
              backgroundColor: isFront
                ? accent
                : "rgba(255,255,255,0.58)",
            },
          ]}
        />

        <Text style={styles.badgeText}>
          {isFront
            ? "IN FOCUS"
            : `CARD ${String(index + 1).padStart(2, "0")}`}
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.metaRow}>
          <View
            style={[
              styles.activeIndicator,
              { backgroundColor: accent },
            ]}
          />

          <Text style={styles.metaText}>
            {isFront ? "SELECTED COLLECTION" : "COLLECTION"}
          </Text>
        </View>

        <Text
          numberOfLines={1}
          style={[
            typography.heading2,
            styles.title,
            { fontSize: Math.min(23, size * 0.095) },
          ]}
        >
          {item.title}
        </Text>

        {item.subtitle ? (
          <Text numberOfLines={1} style={[typography.bodySmall, styles.subtitle]}>
            {item.subtitle}
          </Text>
        ) : null}
      </View>

      <View
        pointerEvents="none"
        style={[
          styles.innerBorder,
          {
            borderColor: "rgba(255,255,255,0.19)",
            borderRadius: radius.card,
          },
        ]}
      />
    </Animated.View>
  );
}

export function PhotoStack({
  items,
  size,
  renderPhoto,
  onChange,
}: Props) {
  const [active, setActive] = useState(0);
  const pressScale = useSharedValue(1);
  const reduceMotion = useReducedMotion();

  const count = items.length;
  const safeActive = count > 0 ? active % count : 0;

  const visibleItems = useMemo(() => {
    return Array.from(
      { length: Math.min(VISIBLE, count) },
      (_, depth) => {
        const index = (safeActive + depth) % count;

        return {
          item: items[index],
          index,
          depth,
        };
      },
    );
  }, [items, count, safeActive]);

  useEffect(() => {
    if (active >= count && count > 0) {
      setActive(0);
    }
  }, [active, count]);

  useEffect(() => {
    return () => cancelAnimation(pressScale);
  }, [pressScale]);

  const pressAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const next = useCallback(() => {
    if (count <= 1) return;

    const nextIndex = (safeActive + 1) % count;

    setActive(nextIndex);
    onChange?.(nextIndex);
  }, [count, safeActive, onChange]);

  const previous = useCallback(() => {
    if (count <= 1) return;

    const previousIndex = (safeActive - 1 + count) % count;

    setActive(previousIndex);
    onChange?.(previousIndex);
  }, [count, safeActive, onChange]);

  const handlePressIn = () => {
    if (reduceMotion || count <= 1) return;

    pressScale.value = withSpring(0.975, PRESS_SPRING);
  };

  const handlePressOut = () => {
    if (reduceMotion || count <= 1) return;

    pressScale.value = withSpring(1, PRESS_SPRING);
  };

  if (count === 0 || size <= 0) return null;

  const wrapperHeight = size + Math.min(ORBIT.y, size * 0.045) * 2 + spacing.lg;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(650)}
      style={[
        styles.wrapper,
        {
          width: size,
          height: wrapperHeight,
        },
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.orbitGlow,
          {
            width: size * 0.72,
            height: size * 0.72,
            borderRadius: size,
          },
        ]}
      >
        <LinearGradient
          colors={[
            "rgba(69,240,172,0.09)",
            "rgba(69,240,172,0.015)",
            "transparent",
          ]}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <Animated.View
        style={[
          styles.carousel,
          {
            width: size,
            height: size,
          },
          pressAnimatedStyle,
        ]}
      >
        {visibleItems.map(({ item, index, depth }) => (
          <StackCard
            key={`${index}-${item.title}`}
            depth={depth}
            index={index}
            size={size}
            item={item}
            photo={renderPhoto?.(index)}
            reduceMotion={reduceMotion}
          />
        ))}

        <Pressable
          onPress={next}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onLongPress={previous}
          disabled={count <= 1}
          accessibilityRole="button"
          accessibilityLabel={
            count > 1
              ? `${items[safeActive].title}. ${safeActive + 1} of ${count}. Tap for next card.`
              : items[safeActive].title
          }
          accessibilityHint={
            count > 1
              ? "Double tap to view the next card. Long press to view the previous card."
              : undefined
          }
          style={styles.interaction}
        />
      </Animated.View>

      {count > 1 ? (
        <View
          accessible={false}
          importantForAccessibility="no"
          style={styles.pagination}
        >
          {items.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                {
                  width: safeActive === index ? 20 : 5,
                  backgroundColor:
                    safeActive === index
                      ? "#45F0AC"
                      : "rgba(255,255,255,0.48)",
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  carousel: {
    position: "relative",
  },
  interaction: {
    ...StyleSheet.absoluteFill,
    zIndex: 200,
  },
  card: {
    position: "absolute",
    top: 0,
    left: 0,
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: "#10271E",
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.19,
    shadowRadius: 18,
    elevation: 7,
  },
  reflection: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "56%",
    opacity: 0.72,
  },
  cardBadge: {
    position: "absolute",
    top: spacing.md,
    right: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 7,
  },
  badgeText: {
    color: "rgba(255,255,255,0.94)",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.15,
  },
  content: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg + 3,
    zIndex: 3,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  activeIndicator: {
    width: 20,
    height: 3,
    borderRadius: 4,
    marginRight: 8,
  },
  metaText: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.25,
  },
  title: {
    color: "#FFFFFF",
    letterSpacing: -0.7,
    textShadowColor: "rgba(0,0,0,0.20)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  subtitle: {
    color: "rgba(255,255,255,0.80)",
    marginTop: 5,
  },
  innerBorder: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
  },
  orbitGlow: {
    position: "absolute",
    top: 1,
    alignSelf: "center",
    overflow: "hidden",
  },
  pagination: {
    position: "absolute",
    bottom: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.13)",
    backgroundColor: "rgba(8,18,14,0.52)",
  },
  dot: {
    height: 5,
    borderRadius: 10,
  },
});
