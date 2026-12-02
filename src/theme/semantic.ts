import { useMemo } from "react";

import { useTheme } from "./ThemeProvider";

type ThemeColors = ReturnType<typeof useTheme>["colors"];

function pick(colors: ThemeColors, names: string[]): string | undefined {
  const bag = colors as unknown as Record<string, unknown>;
  for (const name of names) {
    const value = bag[name];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

/** Adds alpha to a #RRGGBB token. Any other format is returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  return `${color}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

/**
 * Semantic roles built only from the active theme. If your palette names a
 * token differently, add the name to the matching list below.
 * Confirmed from your code: background, text, red, ringStand.
 */
export function useSemanticColors() {
  const { colors, resolvedMode } = useTheme();

  return useMemo(() => {
    const primary =
      pick(colors, ["primary", "brand", "green", "accent"]) ?? colors.ringStand;
    const danger = colors.red;

    return {
      dark: resolvedMode === "dark",
      background: colors.background,
      surface:
        pick(colors, ["surface", "card", "surfaceElevated", "elevated"]) ??
        colors.background,
      text: colors.text,
      textSecondary:
        pick(colors, ["textSecondary", "secondaryText", "muted", "textMuted"]) ??
        withAlpha(colors.text, 0.66),
      border:
        pick(colors, ["border", "separator", "divider", "line", "hairline"]) ??
        withAlpha(colors.text, 0.14),
      primary,
      // Text/icon colour that sits on a primary-coloured button.
      onPrimary: pick(colors, ["onPrimary"]) ?? colors.background,
      danger,
      track: withAlpha(colors.text, 0.06),
      primaryTint: withAlpha(primary, 0.12),
      dangerTint: withAlpha(danger, 0.1),
    };
  }, [colors, resolvedMode]);
}

export type SemanticColors = ReturnType<typeof useSemanticColors>;