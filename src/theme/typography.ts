
/**
 * ANTHROP — Premium Typography System
 *
 * Direction:
 * - Editorial display headings.
 * - Clean, highly readable body text.
 * - Tight metric numerals.
 * - Refined uppercase labels.
 *
 * Existing variant names are preserved.
 */

export const typography = {
  display: {
    fontSize: 38,
    lineHeight: 44,
    fontWeight: "700" as const,
    letterSpacing: -1.4,
  },

  heading1: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700" as const,
    letterSpacing: -0.9,
  },

  heading2: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "700" as const,
    letterSpacing: -0.55,
  },

  heading3: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: "600" as const,
    letterSpacing: -0.3,
  },

  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400" as const,
    letterSpacing: -0.15,
  },

  bodyMedium: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500" as const,
    letterSpacing: -0.2,
  },

  bodySmall: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "400" as const,
    letterSpacing: 0,
  },

  caption: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "500" as const,
    letterSpacing: 0.25,
  },

  label: {
    fontSize: 10,
    lineHeight: 15,
    fontWeight: "700" as const,
    letterSpacing: 1.15,
    textTransform: "uppercase" as const,
  },

  metric: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: "700" as const,
    letterSpacing: -1.35,
    fontVariant: ["tabular-nums"] as "tabular-nums"[],
  },

  metricSmall: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: "600" as const,
    letterSpacing: -0.55,
    fontVariant: ["tabular-nums"] as "tabular-nums"[],
  },
} as const;

export type TypographyVariant = keyof typeof typography;
