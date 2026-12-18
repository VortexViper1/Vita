
import { StyleSheet } from "react-native";

/**
 * ANTHROP — Premium Layout & Geometry System
 *
 * Direction:
 * - Spacious editorial layouts.
 * - Soft, sculpted card geometry.
 * - Consistent spacing between visual layers.
 * - Dedicated sizing for floating surfaces and orbit components.
 *
 * All existing token names are preserved.
 */

export const spacing = {
  // Micro spacing
  xs: 4,
  sm: 8,

  // Standard spacing
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,

  // Large layout spacing
  xxxl: 32,
  huge: 40,

  /** Gap between major sections of a screen. */
  section: 48,

  // Additional premium layout tokens
  screenTop: 28,
  cardPadding: 20,
  cardGap: 16,
  contentGap: 24,
  floatingOffset: 12,
  orbitGap: 14,
} as const;

export const radius = {
  // Small components
  sm: 8,
  md: 12,

  // Standard surfaces
  lg: 16,
  xl: 20,
  xxl: 24,

  /** Large cards and square metric tiles. */
  card: 30,

  /** Extra-large hero panels. */
  hero: 36,

  /** Floating glass panels. */
  floating: 28,

  /** Small icon containers. */
  icon: 14,

  /** Circular elements and pills. */
  pill: 999,
  circle: 999,
} as const;

export const borderWidth = {
  hairline: StyleSheet.hairlineWidth,
  thin: 1,
  medium: 1.5,
  emphasis: 2,
} as const;

export const layout = {
  screenPadding: spacing.xl,
  minTouchTarget: 44,
  maxContentWidth: 720,

  /** Gap between tiles in the two-column metric grid. */
  tileGap: spacing.md,

  /** Main vertical rhythm between dashboard sections. */
  sectionGap: spacing.section,

  /** Standard card internal padding. */
  cardPadding: spacing.cardPadding,

  /** Floating component offset. */
  floatingOffset: spacing.floatingOffset,

  /** Orbit-card spacing. */
  orbitGap: spacing.orbitGap,
} as const;
