import { useMemo } from "react";

import { useTheme } from "../../theme/ThemeProvider";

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
 * Every colour comes from the active theme. If your palette names a token
 * differently, add the name to the matching list below.
 * Confirmed from your code: background, text, red, ringStand.
 */
export function useAuthTheme() {
  const { colors, resolvedMode } = useTheme();

  return useMemo(
    () => ({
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
      primary:
        pick(colors, ["primary", "brand", "green", "accent"]) ??
        colors.ringStand,
      danger: colors.red,
    }),
    [colors, resolvedMode],
  );
}