import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import { useTheme } from "../../theme/ThemeProvider";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const VIEW_BOX = "0 0 200 200";
const A_PATH = "M68 130 L100 68 L132 130 M82 103 L118 103";
const A_LEN = 176;
const ARC = 0.7;

const fadeIn = (progress: number) => {
  "worklet";
  return Math.min(1, progress * 12);
};

function OrbitRing({
  size, r, color, delay, spin,
}: {
  size: number; r: number; color: string; delay: number; spin: number;
}) {
  const C = 2 * Math.PI * r;
  const draw = useSharedValue(0);
  const rot = useSharedValue(0);

  useEffect(() => {
    draw.value = withDelay(delay, withTiming(1, {
      duration: 750, easing: Easing.out(Easing.cubic),
    }));
    rot.value = withRepeat(
      withTiming(1, { duration: Math.abs(spin), easing: Easing.linear }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(draw);
      cancelAnimation(rot);
    };
  }, [draw, rot, delay, spin]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - ARC * draw.value),
    strokeOpacity: fadeIn(draw.value),
  }));
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(spin < 0 ? -1 : 1) * rot.value * 360}deg` }],
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
      <Svg width={size} height={size} viewBox={VIEW_BOX}>
        <Circle cx={100} cy={100} r={r} stroke={color}
          strokeOpacity={0.14} strokeWidth={6} fill="none" />
        <AnimatedCircle cx={100} cy={100} r={r} stroke={color}
          strokeWidth={6} strokeLinecap="round"
          strokeDasharray={`${C} ${C}`} animatedProps={arcProps} fill="none" />
      </Svg>
    </Animated.View>
  );
}

function AMark({ size }: { size: number }) {
  const { colors, resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";
  // Brighter A strokes in dark mode prevent the mark blending into the background.
  const glowColor = isDark ? colors.green : colors.mint;
  const coreColor = isDark ? colors.mint : colors.greenDeep;
  const dotColor = isDark ? colors.mint : colors.green;

  const draw = useSharedValue(0);
  const show = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    draw.value = withDelay(300, withTiming(1, {
      duration: 650, easing: Easing.out(Easing.cubic),
    }));
    show.value = withDelay(750, withTiming(1, { duration: 300 }));
    pulse.value = withDelay(900, withRepeat(withTiming(1, {
      duration: 650,
    }), -1, true));
    return () => {
      cancelAnimation(draw);
      cancelAnimation(show);
      cancelAnimation(pulse);
    };
  }, [draw, show, pulse]);

  const glowProps = useAnimatedProps(() => ({
    strokeDashoffset: A_LEN * (1 - draw.value),
    strokeOpacity: 0.32 * fadeIn(draw.value),
  }));
  const coreProps = useAnimatedProps(() => ({
    strokeDashoffset: A_LEN * (1 - draw.value),
    strokeOpacity: fadeIn(draw.value),
  }));
  const dotProps = useAnimatedProps(() => ({
    r: 4.5 + 2.5 * pulse.value,
    fillOpacity: show.value,
  }));

  return (
    <Svg width={size} height={size} viewBox={VIEW_BOX}
      style={StyleSheet.absoluteFill}>
      <AnimatedPath d={A_PATH} stroke={glowColor} strokeWidth={17}
        strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={`${A_LEN} ${A_LEN}`} animatedProps={glowProps}
        fill="none" />
      <AnimatedPath d={A_PATH} stroke={coreColor} strokeWidth={7}
        strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={`${A_LEN} ${A_LEN}`} animatedProps={coreProps}
        fill="none" />
      <AnimatedCircle cx={100} cy={58} r={4.5} fill={dotColor}
        fillOpacity={0} animatedProps={dotProps} />
    </Svg>
  );
}

/** Three orbiting brand-green rings around a self-drawing Anthrop A. */
export function RotatingVitaRing({ size = 200 }: { size?: number }) {
  const { colors, resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";

  const outerRing = isDark ? colors.green : colors.greenDeep;
  const middleRing = colors.mint;
  const innerRing = isDark ? colors.greenStrong : colors.green;

  return (
    <View pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}>
      <OrbitRing size={size} r={88} color={outerRing} delay={0} spin={5200} />
      <OrbitRing size={size} r={72} color={middleRing} delay={120} spin={-4000} />
      <OrbitRing size={size} r={56} color={innerRing} delay={240} spin={3000} />
      <AMark size={size} />
    </View>
  );
}

export default RotatingVitaRing;
