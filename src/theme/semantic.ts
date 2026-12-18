
import { useMemo } from "react";
import { useTheme } from "./ThemeProvider";

type ThemeColors = ReturnType<typeof useTheme>["colors"];

function pick(colors: ThemeColors, names: string[]): string | undefined {
  const bag = colors as unknown as Record<string, unknown>;

  for (const name of names) {
    const value = bag[name];

    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  return undefined;
}

/** Adds alpha to a #RRGGBB token. Other formats remain unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;

  const safeAlpha = Math.max(0, Math.min(1, alpha));

  return `${color}${Math.round(safeAlpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}

export function useSemanticColors() {
  const { colors, resolvedMode } = useTheme();

  return useMemo(() => {
    const primary =
      pick(colors, ["primary", "brand", "green", "accent"]) ??
      colors.ringStand;

    const danger = colors.red;

    const textSecondary =
      pick(colors, [
        "textSecondary",
        "secondaryText",
        "muted",
        "textMuted",
      ]) ?? withAlpha(colors.text, 0.66);

    const border =
      pick(colors, [
        "border",
        "separator",
        "divider",
        "line",
        "hairline",
      ]) ?? withAlpha(colors.text, 0.14);

    return {
      dark: resolvedMode === "dark",

      background: colors.background,
      surface:
        pick(colors, [
          "surface",
          "card",
          "surfaceElevated",
          "elevated",
        ]) ?? colors.background,

      text: colors.text,
      textSecondary,
      border,

      primary,
      onPrimary:
        pick(colors, ["onPrimary"]) ?? colors.background,

      danger,

      track: withAlpha(colors.text, 0.07),
      primaryTint: withAlpha(primary, 0.13),
      dangerTint: withAlpha(danger, 0.11),

      // Premium glass roles
      glass:
        pick(colors, ["glassFill"]) ?? colors.surface,
      glassStrong:
        pick(colors, ["glassFillStrong"]) ?? colors.surface,
      glassBorder:
        pick(colors, ["glassBorder"]) ?? border,
      glassHighlight:
        pick(colors, ["glassHighlight"]) ?? withAlpha(colors.white, 0.08),
      glow:
        pick(colors, ["glowTop"]) ?? withAlpha(primary, 0.16),
    };
  }, [colors, resolvedMode]);
}

export type SemanticColors = ReturnType<typeof useSemanticColors>;
