
/**
 * ANTHROP — Premium Visual Color System
 *
 * Visual direction:
 * - Dark: Obsidian forest, luminous emerald, electric mint.
 * - Light: Frosted mint, crisp porcelain, deep botanical green.
 * - Glass: Layered translucent surfaces with luminous edges.
 * - Accents: High-energy colors for health metrics and data visualization.
 *
 * Existing token names are preserved.
 * darkColors remains the source of truth for the key set.
 */

export const darkColors = {
  // Backgrounds — cinematic obsidian forest
  background: "#050D0A",
  backgroundRaised: "#091711",
  backgroundElevated: "#10251B",

  // Surfaces — layered emerald depth
  surface: "#0D2118",
  surfaceAlt: "#132D21",
  surfaceMuted: "#1B3B2C",

  // Borders / rules — subtle luminous edges
  line: "rgba(117,255,190,0.07)",
  lineStrong: "rgba(117,255,190,0.15)",
  border: "rgba(151,255,204,0.13)",
  borderStrong: "rgba(151,255,204,0.30)",

  // Text — crisp high-contrast typography
  ink: "#F4FFF8",
  text: "#F4FFF8",
  inkSoft: "#B6D0C1",
  textSecondary: "#B6D0C1",
  inkMuted: "#819D8C",
  textMuted: "#819D8C",

  // Brand / accent — electric emerald
  green: "#45F0AC",
  greenStrong: "#27D995",
  greenDeep: "#087B50",
  primary: "#45F0AC",
  mint: "#A0FFD0",

  // Semantic accents
  cream: "#E8DFC9",
  amber: "#FFBF5E",
  red: "#FF647C",
  blue: "#62B8FF",

  // Activity rings — vivid independent identities
  ringMove: "#FF527A",
  ringExercise: "#C5FF61",
  ringStand: "#45E9EF",

  // Sleep stages
  sleepAwake: "#FF906B",
  sleepRem: "#FFD166",
  sleepCore: "#B9F56A",
  sleepDeep: "#45F0AC",

  // Glass — layered translucent materials
  glassFill: "rgba(20,55,38,0.48)",
  glassFillStrong: "rgba(10,31,21,0.88)",
  glassBorder: "rgba(215,255,231,0.12)",
  glassHighlight: "rgba(255,255,255,0.085)",
  glassGradientStart: "rgba(69,240,172,0.20)",
  glassGradientEnd: "rgba(13,33,24,0.18)",
  glowTop: "rgba(69,240,172,0.24)",
  scrim: "rgba(1,7,4,0.76)",

  // Base
  white: "#FFFFFF",
  black: "#000000",
} as const;

export const lightColors = {
  // Backgrounds — cool mint atmosphere
  background: "#EAF4EE",
  backgroundRaised: "#F9FFFB",
  backgroundElevated: "#FFFFFF",

  // Surfaces — porcelain and soft botanical tones
  surface: "#FFFFFF",
  surfaceAlt: "#F2F9F4",
  surfaceMuted: "#E1F0E6",

  // Borders / rules
  line: "rgba(13,78,47,0.07)",
  lineStrong: "rgba(13,78,47,0.15)",
  border: "rgba(13,78,47,0.12)",
  borderStrong: "rgba(13,78,47,0.26)",

  // Text
  ink: "#0A2116",
  text: "#0A2116",
  inkSoft: "#3C5B49",
  textSecondary: "#3C5B49",
  inkMuted: "#718A79",
  textMuted: "#718A79",

  // Brand / accent
  green: "#13A66B",
  greenStrong: "#078653",
  greenDeep: "#075B39",
  primary: "#13A66B",
  mint: "#45C98D",

  // Semantic accents
  cream: "#84765D",
  amber: "#B87512",
  red: "#DC4260",
  blue: "#1976D2",

  // Activity rings
  ringMove: "#E83F68",
  ringExercise: "#79BD27",
  ringStand: "#13AEB6",

  // Sleep stages
  sleepAwake: "#DE754C",
  sleepRem: "#D2A52B",
  sleepCore: "#86B83B",
  sleepDeep: "#13A66B",

  // Glass
  glassFill: "rgba(255,255,255,0.68)",
  glassFillStrong: "rgba(255,255,255,0.94)",
  glassBorder: "rgba(24,112,70,0.13)",
  glassHighlight: "rgba(255,255,255,0.96)",
  glassGradientStart: "rgba(49,190,120,0.12)",
  glassGradientEnd: "rgba(255,255,255,0.48)",
  glowTop: "rgba(35,174,105,0.14)",
  scrim: "rgba(5,25,14,0.42)",

  // Base
  white: "#FFFFFF",
  black: "#000000",
} as const;

export type AppColors = {
  [K in keyof typeof darkColors]: string;
};

export type ColorKey = keyof AppColors;
