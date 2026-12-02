/**
 * Application color tokens.
 *
 * Direction
 * - Dark (emerald glass): deep forest canvas, translucent emerald surfaces,
 *   soft mint highlights. Depth comes from translucency + 1px borders.
 * - Light: mint-tinted cool canvas with white cards.
 *
 * All existing token names are unchanged. `glass*` and `sleep*` tokens are
 * additions. `darkColors` is the source of truth for the key set.
 */

export const darkColors = {
  // Backgrounds
  background: "#071510",
  backgroundRaised: "#0B1D16",
  backgroundElevated: "#163328",

  // Surfaces (each step is one notch lighter than the last)
  surface: "#10271E",
  surfaceAlt: "#163328",
  surfaceMuted: "#1F4034",

  // Borders / rules
  line: "rgba(120,217,179,0.08)",
  lineStrong: "rgba(120,217,179,0.16)",
  border: "rgba(160,230,200,0.14)",
  borderStrong: "rgba(160,230,200,0.28)",

  // Text
  ink: "#F3F7F4",
  text: "#F3F7F4",
  inkSoft: "#B3C5BB",
  textSecondary: "#B3C5BB",
  inkMuted: "#8FA59A",
  textMuted: "#8FA59A",

  // Brand / accent (positive, primary actions)
  green: "#39C99A",
  greenStrong: "#2DB085",
  greenDeep: "#1B6B52",
  primary: "#39C99A",
  mint: "#78D9B3",

  // Semantic accents
  cream: "#D8D2C4",
  amber: "#F2B04A",
  red: "#FF6B6B",
  blue: "#4DA3FF",

  // Activity rings
  ringMove: "#F5617F",
  ringExercise: "#B8E86B",
  ringStand: "#4FD8E0",

  // Sleep stages
  sleepAwake: "#F28B5B",
  sleepRem: "#F2C14E",
  sleepCore: "#A7DB5C",
  sleepDeep: "#39C99A",

  // Glass
  glassFill: "rgba(22,51,40,0.55)",
  glassFillStrong: "rgba(14,36,28,0.88)",
  glassBorder: "rgba(255,255,255,0.10)",
  glassHighlight: "rgba(255,255,255,0.07)",
  glassGradientStart: "rgba(57,201,154,0.16)",
  glassGradientEnd: "rgba(16,39,30,0.40)",
  glowTop: "rgba(57,201,154,0.20)",
  scrim: "rgba(3,10,7,0.6)",

  // Base
  white: "#FFFFFF",
  black: "#000000",
} as const;

export const lightColors = {
  // Backgrounds
  background: "#EEF5F1",
  backgroundRaised: "#FFFFFF",
  backgroundElevated: "#FFFFFF",

  // Surfaces (cards are white on the mint canvas; each step is darker)
  surface: "#FFFFFF",
  surfaceAlt: "#F3F8F5",
  surfaceMuted: "#E3EEE8",

  // Borders / rules
  line: "rgba(20,70,50,0.08)",
  lineStrong: "rgba(20,70,50,0.18)",
  border: "rgba(20,70,50,0.14)",
  borderStrong: "rgba(20,70,50,0.30)",

  // Text
  ink: "#10201A",
  text: "#10201A",
  inkSoft: "#44564D",
  textSecondary: "#44564D",
  inkMuted: "#6E8077",
  textMuted: "#6E8077",

  // Brand / accent (positive, primary actions)
  green: "#1E7F52",
  greenStrong: "#186B44",
  greenDeep: "#125236",
  primary: "#1E7F52",
  mint: "#2FA36B",

  // Semantic accents
  cream: "#7A705C",
  amber: "#A86200",
  red: "#D7352F",
  blue: "#0066CC",

  // Activity rings
  ringMove: "#E0345B",
  ringExercise: "#6FCB10",
  ringStand: "#12AEB4",

  // Sleep stages
  sleepAwake: "#D9693A",
  sleepRem: "#C99A12",
  sleepCore: "#7BB32E",
  sleepDeep: "#1E7F52",

  // Glass
  glassFill: "rgba(255,255,255,0.72)",
  glassFillStrong: "rgba(255,255,255,0.92)",
  glassBorder: "rgba(30,127,82,0.14)",
  glassHighlight: "rgba(255,255,255,0.90)",
  glassGradientStart: "rgba(30,127,82,0.08)",
  glassGradientEnd: "rgba(255,255,255,0.60)",
  glowTop: "rgba(30,127,82,0.12)",
  scrim: "rgba(16,32,26,0.35)",

  // Base
  white: "#FFFFFF",
  black: "#000000",
} as const;

export type AppColors = {
  [K in keyof typeof darkColors]: string;
};

export type ColorKey = keyof AppColors;