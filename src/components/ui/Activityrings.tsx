import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { useTheme } from "../../theme/ThemeProvider";

/* -------------------------------------------------------------------------- */
/*  Public types (unchanged, plus one optional prop: onPress)                  */
/* -------------------------------------------------------------------------- */

export type Ring = {
  id?: string | number;
  label?: string;
  name?: string;
  progress?: number | null;
  value?: number | null;
  goal?: number | null;
  unit?: string;
  color: string;
  highlightColor?: string;
  trackColor?: string;
  isAvailable?: boolean;
};

export type ActivityRingsProps = {
  rings: Ring[];
  size?: number;

  /** Legacy API: retained for existing components. */
  stroke?: number;
  gap?: number;

  /** New API: strokeWidth takes precedence over stroke. */
  strokeWidth?: number;

  duration?: number;
  trackColor?: string;
  ambientMotion?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: React.ReactNode;

  /**
   * Optional. When provided the rings become pressable and respond with a
   * spring scale + light boost. Omit it and nothing intercepts touches.
   */
  onPress?: () => void;
};

/* -------------------------------------------------------------------------- */
/*  Internal types                                                             */
/* -------------------------------------------------------------------------- */

type NormalizedRing = {
  key: string;
  label: string;
  value: number | null;
  goal: number | null;
  unit?: string;
  progress: number | null;
  color: string;
  highlightColor: string;
  trackColor: string;
};

/** Global (per-component) motion channels shared by every ring. */
type Motion = {
  /** 0..1 breathing, drives glow intensity. */
  ambient: SharedValue<number>;
  /** 0..1 linear loop, each ring reads its own window of it. */
  sweep: SharedValue<number>;
  /** 0..1 spring, press feedback. */
  press: SharedValue<number>;
  /** 0..1 one-shot, centre light fade-in. */
  intro: SharedValue<number>;
};

/** Per-ring channels, passed to every layer of that ring. */
type Channels = {
  progress: SharedValue<number>;
  reveal: SharedValue<number>;
  present: SharedValue<number>;
  bloom: SharedValue<number>;
  ambient: SharedValue<number>;
  sweep: SharedValue<number>;
  press: SharedValue<number>;
};

/** Theme-derived rendering parameters (tokens only, no new colour values). */
type Look = {
  dark: boolean;
  /** Overall glow intensity multiplier. Lower in light mode. */
  glow: number;
  /** Specular colour taken from theme tokens. */
  specular: string;
};

/* -------------------------------------------------------------------------- */
/*  Constants                                                                  */
/* -------------------------------------------------------------------------- */

const DEFAULT_SIZE = 180;
const DEFAULT_STROKE = 20;
const DEFAULT_GAP = 3;
const DEFAULT_DURATION = 950;

const STAGGER_MS = 140;
const REVEAL_MS = 700;
const AMBIENT_MS = 4200;
const SWEEP_CYCLE_MS = 6400;
/** Fraction of the sweep cycle each ring's highlight takes to travel. */
const SWEEP_SPAN = 0.55;

const EASE_FILL = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_SOFT = Easing.inOut(Easing.sin);
const EASE_OUT = Easing.out(Easing.cubic);

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);
}

function easeInOutCubic(x: number) {
  "worklet";
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function normalizeRings(
  rings: Ring[] | undefined,
  defaultTrack: string
): NormalizedRing[] {
  if (!Array.isArray(rings)) return [];

  return rings.map((ring, index) => {
    const label = ring.label ?? ring.name ?? `Metric ${index + 1}`;
    const value = isFiniteNumber(ring.value) ? ring.value : null;
    const goal = isFiniteNumber(ring.goal) && ring.goal > 0 ? ring.goal : null;

    let progress: number | null = null;
    if (ring.isAvailable !== false) {
      if (isFiniteNumber(ring.progress)) {
        progress = clamp01(ring.progress);
      } else if (value !== null && goal !== null) {
        progress = clamp01(value / goal);
      }
    }

    return {
      key: `${String(ring.id ?? label)}-${index}`,
      label,
      value,
      goal,
      unit: ring.unit,
      progress,
      color: ring.color,
      highlightColor: ring.highlightColor ?? ring.color,
      trackColor: ring.trackColor ?? defaultTrack,
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  ArcLayer: one arc (glow, main stroke or edge sheen) driven by progress     */
/* -------------------------------------------------------------------------- */

type ArcLayerProps = {
  ch: Channels;
  center: number;
  radius: number;
  width: number;
  stroke: string;
  /** Peak opacity before modulation. */
  baseOpacity: number;
  /** 0..1, how much ambient breathing modulates opacity. */
  breathe: number;
  /** Opacity gain at the peak of the completion bloom. */
  bloomGain: number;
  /** Width gain (fraction) at the peak of the completion bloom. */
  bloomWidth: number;
  /** Opacity gain while pressed. */
  pressGain: number;
};

const ArcLayer = React.memo(function ArcLayer({
  ch,
  center,
  radius,
  width,
  stroke,
  baseOpacity,
  breathe,
  bloomGain,
  bloomWidth,
  pressGain,
}: ArcLayerProps) {
  const circumference = 2 * Math.PI * radius;
  const dash = useMemo(
    () => [circumference, circumference],
    [circumference]
  );

  const animatedProps = useAnimatedProps(() => {
    const p = ch.progress.value;
    // Fades the round cap in so tiny values never pop in as a dot.
    const ramp = Math.min(1, p * 40);
    const breath = 1 - breathe + breathe * (0.6 + 0.4 * ch.ambient.value);
    const gain = 1 + bloomGain * ch.bloom.value + pressGain * ch.press.value;

    return {
      strokeDashoffset: circumference * (1 - p),
      strokeOpacity: Math.min(
        1,
        baseOpacity *
          breath *
          gain *
          ramp *
          ch.reveal.value *
          ch.present.value
      ),
      strokeWidth: width * (1 + bloomWidth * ch.bloom.value),
    };
  });

  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={radius}
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dash}
      strokeDashoffset={circumference}
      strokeOpacity={0}
      rotation={-90}
      originX={center}
      originY={center}
      animatedProps={animatedProps}
    />
  );
});

/* -------------------------------------------------------------------------- */
/*  SweepArc: a short light segment that travels along the filled arc          */
/* -------------------------------------------------------------------------- */

type SweepArcProps = {
  ch: Channels;
  index: number;
  center: number;
  radius: number;
  width: number;
  stroke: string;
  /** Segment length as a fraction of the full circumference. */
  segFraction: number;
  baseOpacity: number;
};

const SweepArc = React.memo(function SweepArc({
  ch,
  index,
  center,
  radius,
  width,
  stroke,
  segFraction,
  baseOpacity,
}: SweepArcProps) {
  const circumference = 2 * Math.PI * radius;
  const seg = Math.max(width * 1.2, circumference * segFraction);
  const period = seg + circumference;
  const dash = useMemo(() => [seg, circumference], [seg, circumference]);
  const windowStart = Math.min(index * 0.1, 0.4);

  const animatedProps = useAnimatedProps(() => {
    const length = circumference * ch.progress.value;
    const local = (ch.sweep.value - windowStart) / SWEEP_SPAN;

    // Hidden unless inside this ring's window and the arc is long enough.
    if (local <= 0 || local >= 1 || length < seg * 1.4) {
      return { strokeOpacity: 0, strokeDashoffset: period };
    }

    const travel = length - seg;
    const start = easeInOutCubic(local) * travel;
    const envelope = Math.sin(Math.PI * local);

    return {
      strokeOpacity: Math.min(
        1,
        baseOpacity *
          envelope *
          (1 + 0.4 * ch.press.value) *
          ch.reveal.value *
          ch.present.value
      ),
      strokeDashoffset: (period - start) % period,
    };
  });

  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={radius}
      fill="none"
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dash}
      strokeDashoffset={period}
      strokeOpacity={0}
      rotation={-90}
      originX={center}
      originY={center}
      animatedProps={animatedProps}
    />
  );
});

/* -------------------------------------------------------------------------- */
/*  RingArc: track + every layer for a single ring, owns its motion state      */
/* -------------------------------------------------------------------------- */

type RingArcProps = {
  ring: NormalizedRing;
  index: number;
  radius: number;
  strokeWidth: number;
  center: number;
  duration: number;
  reduceMotion: boolean;
  motion: Motion;
  look: Look;
  gradientId: string;
};

const RingArc = React.memo(function RingArc({
  ring,
  index,
  radius,
  strokeWidth,
  center,
  duration,
  reduceMotion,
  motion,
  look,
  gradientId,
}: RingArcProps) {
  const progress = useSharedValue(0);
  const reveal = useSharedValue(0);
  const bloom = useSharedValue(0);
  const available = ring.progress !== null;
  const present = useSharedValue(available ? 1 : 0);

  const target = ring.progress ?? 0;
  const lastTarget = useRef<number | null>(null);

  // Mount the (relatively costly) light layers only once data has existed.
  const [armed, setArmed] = useState(available);
  if (available && !armed) setArmed(true);

  const ch = useMemo<Channels>(
    () => ({
      progress,
      reveal,
      present,
      bloom,
      ambient: motion.ambient,
      sweep: motion.sweep,
      press: motion.press,
    }),
    [progress, reveal, present, bloom, motion]
  );

  // Staggered entrance for track and light.
  useEffect(() => {
    if (reduceMotion) {
      reveal.value = 1;
      return;
    }
    reveal.value = withDelay(
      index * STAGGER_MS,
      withTiming(1, {
        duration: REVEAL_MS,
        easing: EASE_OUT,
        reduceMotion: ReduceMotion.System,
      })
    );
    return () => cancelAnimation(reveal);
  }, [reduceMotion, index, reveal]);

  // Smooth availability transitions instead of mounting/unmounting arcs.
  useEffect(() => {
    const next = available ? 1 : 0;
    if (reduceMotion) {
      present.value = next;
      return;
    }
    present.value = withTiming(next, {
      duration: 320,
      easing: EASE_SOFT,
      reduceMotion: ReduceMotion.System,
    });
    return () => cancelAnimation(present);
  }, [available, reduceMotion, present]);

  // Progress: staggered fill on first run, shorter retargeting afterwards.
  // withTiming always starts from the current value, so rapid changes never jump.
  useEffect(() => {
    const previous = lastTarget.current;
    lastTarget.current = target;

    cancelAnimation(progress);

    if (reduceMotion || duration <= 0) {
      progress.value = target;
      bloom.value = 0;
      return;
    }

    const isFirst = previous === null;
    const completes = previous !== null && previous < 1 && target >= 1;

    progress.value = withDelay(
      isFirst ? index * STAGGER_MS : 0,
      withTiming(
        target,
        {
          duration: isFirst ? duration : Math.max(350, duration * 0.75),
          easing: EASE_FILL,
          reduceMotion: ReduceMotion.System,
        },
        completes
          ? (finished) => {
              "worklet";
              if (finished) {
                bloom.value = withSequence(
                  withTiming(1, {
                    duration: 280,
                    easing: Easing.out(Easing.cubic),
                  }),
                  withTiming(0, {
                    duration: 1100,
                    easing: Easing.inOut(Easing.quad),
                  })
                );
              }
            }
          : undefined
      )
    );

    return () => cancelAnimation(progress);
  }, [target, index, duration, reduceMotion, progress, bloom]);

  useEffect(() => () => cancelAnimation(bloom), [bloom]);

  const trackProps = useAnimatedProps(() => ({
    strokeOpacity: (0.4 + 0.32 * present.value) * reveal.value,
  }));

  const { dark, glow, specular } = look;

  return (
    <>
      <AnimatedCircle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={ring.trackColor}
        strokeWidth={strokeWidth}
        strokeOpacity={0}
        animatedProps={trackProps}
      />

      {armed && (
        <>
          {/* Outer, wide, soft glow */}
          <ArcLayer
            ch={ch}
            center={center}
            radius={radius}
            width={strokeWidth * 2.4}
            stroke={ring.color}
            baseOpacity={0.06 * glow}
            breathe={0.8}
            bloomGain={1.4}
            bloomWidth={0.18}
            pressGain={0.8}
          />
          {/* Inner, tighter glow */}
          <ArcLayer
            ch={ch}
            center={center}
            radius={radius}
            width={strokeWidth * 1.55}
            stroke={ring.color}
            baseOpacity={0.13 * glow}
            breathe={0.6}
            bloomGain={1}
            bloomWidth={0.12}
            pressGain={0.5}
          />
          {/* Main gradient arc */}
          <ArcLayer
            ch={ch}
            center={center}
            radius={radius}
            width={strokeWidth}
            stroke={`url(#${gradientId})`}
            baseOpacity={1}
            breathe={0}
            bloomGain={0}
            bloomWidth={0.04}
            pressGain={0}
          />
          {/* Fine luminous edge along the outer rim of the arc */}
          <ArcLayer
            ch={ch}
            center={center}
            radius={radius + strokeWidth * 0.3}
            width={strokeWidth * 0.14}
            stroke={specular}
            baseOpacity={dark ? 0.38 : 0.5}
            breathe={0.3}
            bloomGain={0.6}
            bloomWidth={0}
            pressGain={0.3}
          />
          {/* Travelling light: halo, then a thin bright core */}
          <SweepArc
            ch={ch}
            index={index}
            center={center}
            radius={radius}
            width={strokeWidth * 1.7}
            stroke={ring.highlightColor}
            segFraction={0.09}
            baseOpacity={(dark ? 0.34 : 0.22) * Math.max(0.6, glow)}
          />
          <SweepArc
            ch={ch}
            index={index}
            center={center}
            radius={radius}
            width={strokeWidth * 0.34}
            stroke={specular}
            segFraction={0.07}
            baseOpacity={dark ? 0.85 : 0.7}
          />
        </>
      )}
    </>
  );
});

/* -------------------------------------------------------------------------- */
/*  CoreGlow: soft radial light behind the rings                               */
/* -------------------------------------------------------------------------- */

type CoreGlowProps = {
  motion: Motion;
  center: number;
  radius: number;
  gradientId: string;
  baseOpacity: number;
};

const CoreGlow = React.memo(function CoreGlow({
  motion,
  center,
  radius,
  gradientId,
  baseOpacity,
}: CoreGlowProps) {
  const animatedProps = useAnimatedProps(() => ({
    opacity: Math.min(
      1,
      baseOpacity *
        (0.78 + 0.22 * motion.ambient.value) *
        motion.intro.value *
        (1 + 0.5 * motion.press.value)
    ),
  }));

  return (
    <AnimatedCircle
      cx={center}
      cy={center}
      r={radius}
      fill={`url(#${gradientId})`}
      opacity={0}
      animatedProps={animatedProps}
    />
  );
});

/* -------------------------------------------------------------------------- */
/*  ActivityRings                                                              */
/* -------------------------------------------------------------------------- */

function ActivityRingsComponent({
  rings,
  size = DEFAULT_SIZE,
  stroke,
  strokeWidth,
  gap = DEFAULT_GAP,
  duration = DEFAULT_DURATION,
  trackColor,
  ambientMotion = true,
  accessibilityLabel = "Activity progress",
  style,
  testID,
  children,
  onPress,
}: ActivityRingsProps) {
  const { colors, resolvedMode } = useTheme();
  const reduceMotion = useReducedMotion();

  const ambient = useSharedValue(0);
  const sweep = useSharedValue(0);
  const press = useSharedValue(0);
  const intro = useSharedValue(0);

  const motion = useMemo<Motion>(
    () => ({ ambient, sweep, press, intro }),
    [ambient, sweep, press, intro]
  );

  const rawId = useId();
  const idPrefix = `activity-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const dark = resolvedMode === "dark";
  const look = useMemo<Look>(
    () => ({
      dark,
      glow: dark ? 1 : 0.55,
      // Theme tokens only: light text on dark themes, background on light.
      specular: dark ? colors.text : colors.background,
    }),
    [dark, colors.text, colors.background]
  );

  const diameter = isFiniteNumber(size) ? Math.max(1, size) : DEFAULT_SIZE;

  const requestedStroke = isFiniteNumber(strokeWidth)
    ? strokeWidth
    : isFiniteNumber(stroke)
      ? stroke
      : DEFAULT_STROKE;

  const safeStroke = Math.max(1, requestedStroke);
  const safeGap = Math.max(0, isFiniteNumber(gap) ? gap : DEFAULT_GAP);
  const safeDuration = Math.max(
    0,
    isFiniteNumber(duration) ? duration : DEFAULT_DURATION
  );

  const defaultTrack = trackColor ?? colors.surfaceMuted;

  // Re-normalise only when a primitive input really changed, so parents that
  // pass a fresh `rings` array every render do not retrigger the rings.
  const signature = Array.isArray(rings)
    ? rings
        .map((r) =>
          [
            r.id,
            r.label,
            r.name,
            r.progress,
            r.value,
            r.goal,
            r.unit,
            r.color,
            r.highlightColor,
            r.trackColor,
            r.isAvailable,
          ].join("|")
        )
        .join("~")
    : "";

  const normalizedRings = useMemo(
    () => normalizeRings(rings, defaultTrack),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature, defaultTrack]
  );

  const ringCount = normalizedRings.length;
  const center = diameter / 2;

  // Keep every ring inside the available circular area.
  const effectiveStroke =
    ringCount > 0
      ? Math.min(
          safeStroke,
          Math.max(
            1,
            (center - 2 - safeGap * Math.max(0, ringCount - 1)) / ringCount
          )
        )
      : safeStroke;

  const effectiveGap = Math.min(
    safeGap,
    Math.max(
      0,
      (center - ringCount * effectiveStroke) / Math.max(1, ringCount - 1)
    )
  );

  const outerRadius = center - effectiveStroke / 2 - 1;

  const radii = useMemo(
    () =>
      normalizedRings.map((_, index) =>
        Math.max(0.5, outerRadius - index * (effectiveStroke + effectiveGap))
      ),
    [normalizedRings, outerRadius, effectiveStroke, effectiveGap]
  );

  // The SVG is larger than the layout box so glow can bleed outside the outer
  // ring without being clipped. Layout size is unchanged.
  const pad = Math.ceil(effectiveStroke) + 2;
  const svgSize = diameter + pad * 2;
  const svgCenter = center + pad;

  // Ambient breathing and the travelling highlight. Both stop completely when
  // ambientMotion is off or the user prefers reduced motion.
  useEffect(() => {
    cancelAnimation(ambient);
    cancelAnimation(sweep);

    if (!ambientMotion || reduceMotion || ringCount === 0) {
      ambient.value = 0.75;
      sweep.value = 0;
      return;
    }

    ambient.value = withSequence(
      withTiming(0, { duration: 300, reduceMotion: ReduceMotion.System }),
      withRepeat(
        withTiming(1, {
          duration: AMBIENT_MS,
          easing: EASE_SOFT,
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        true
      )
    );

    // Wait for the entrance to settle before the first sweep.
    sweep.value = 0;
    sweep.value = withDelay(
      safeDuration + ringCount * STAGGER_MS + 200,
      withRepeat(
        withTiming(1, {
          duration: SWEEP_CYCLE_MS,
          easing: Easing.linear,
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        false
      )
    );

    return () => {
      cancelAnimation(ambient);
      cancelAnimation(sweep);
    };
  }, [ambientMotion, reduceMotion, ringCount, safeDuration, ambient, sweep]);

  useEffect(() => {
    if (reduceMotion) {
      intro.value = 1;
      return;
    }
    intro.value = withTiming(1, {
      duration: 1100,
      easing: EASE_OUT,
      reduceMotion: ReduceMotion.System,
    });
    return () => cancelAnimation(intro);
  }, [reduceMotion, intro]);

  useEffect(
    () => () => {
      cancelAnimation(press);
    },
    [press]
  );

  const handlePressIn = useCallback(() => {
    if (reduceMotion) return;
    press.value = withSpring(1, {
      damping: 20,
      stiffness: 400,
      mass: 0.5,
      reduceMotion: ReduceMotion.System,
    });
  }, [press, reduceMotion]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion) return;
    press.value = withSpring(0, {
      damping: 9,
      stiffness: 220,
      mass: 0.6,
      reduceMotion: ReduceMotion.System,
    });
  }, [press, reduceMotion]);

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.035 * press.value }],
  }));

  if (ringCount === 0 || !isFiniteNumber(size) || size <= 0) {
    return null;
  }

  const coreRadius = radii[ringCount - 1];
  const coreColor = normalizedRings[0].color;

  const spokenRings = normalizedRings.map((ring) => {
    if (ring.progress === null) {
      return `${ring.label}: data unavailable`;
    }

    if (ring.value !== null && ring.goal !== null) {
      return `${ring.label}: ${formatNumber(ring.value)} of ${formatNumber(
        ring.goal
      )}${ring.unit ? ` ${ring.unit}` : ""}`;
    }

    return `${ring.label}: ${Math.round(ring.progress * 100)} percent`;
  });

  const coreId = `${idPrefix}-core`;

  return (
    <AnimatedPressable
      testID={testID}
      onPress={onPress}
      onPressIn={onPress ? handlePressIn : undefined}
      onPressOut={onPress ? handlePressOut : undefined}
      style={[
        styles.container,
        { width: diameter, height: diameter },
        style,
        onPress ? pressStyle : null,
      ]}
      accessible
      accessibilityLabel={`${accessibilityLabel}. ${spokenRings.join(". ")}`}
      accessibilityRole={onPress ? "button" : "image"}
    >
      <Svg
        width={svgSize}
        height={svgSize}
        viewBox={`0 0 ${svgSize} ${svgSize}`}
        style={[styles.svg, { left: -pad, top: -pad }]}
        pointerEvents="none"
        accessible={false}
      >
        <Defs>
          {normalizedRings.map((ring, index) => (
            <LinearGradient
              key={ring.key}
              id={`${idPrefix}-ring-${index}`}
              x1="0%"
              y1="100%"
              x2="100%"
              y2="0%"
            >
              <Stop offset="0%" stopColor={ring.color} />
              <Stop offset="100%" stopColor={ring.highlightColor} />
            </LinearGradient>
          ))}

          <RadialGradient
            id={coreId}
            cx="50%"
            cy="50%"
            r="50%"
            fx="50%"
            fy="50%"
          >
            <Stop offset="0%" stopColor={coreColor} stopOpacity={1} />
            <Stop offset="55%" stopColor={coreColor} stopOpacity={0.35} />
            <Stop offset="100%" stopColor={coreColor} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {coreRadius > 4 && (
          <CoreGlow
            motion={motion}
            center={svgCenter}
            radius={coreRadius}
            gradientId={coreId}
            baseOpacity={dark ? 0.2 : 0.1}
          />
        )}

        {normalizedRings.map((ring, index) => (
          <RingArc
            key={ring.key}
            ring={ring}
            index={index}
            radius={radii[index]}
            strokeWidth={effectiveStroke}
            center={svgCenter}
            duration={safeDuration}
            reduceMotion={reduceMotion}
            motion={motion}
            look={look}
            gradientId={`${idPrefix}-ring-${index}`}
          />
        ))}
      </Svg>

      {children !== undefined && children !== null && (
        <View pointerEvents="box-none" style={styles.centerContent}>
          {children}
        </View>
      )}
    </AnimatedPressable>
  );
}

export const ActivityRings = React.memo(ActivityRingsComponent);
ActivityRings.displayName = "ActivityRings";

const styles = StyleSheet.create({
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  svg: {
    position: "absolute",
  },
  centerContent: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});