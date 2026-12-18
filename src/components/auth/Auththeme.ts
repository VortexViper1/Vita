import { useMemo } from "react";

import { useTheme } from "../../theme/ThemeProvider";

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

/**
 * Adds alpha to a six-digit hex token. Non-hex values are returned unchanged
 * so rgba(), named colours and gradients are never accidentally corrupted.
 */
export function withAlpha(color: string, alpha: number): string {
  const safeAlpha = Math.max(0, Math.min(1, alpha));

  if (/^#[0-9a-f]{6}$/i.test(color)) {
    return `${color}${Math.round(safeAlpha * 255)
      .toString(16)
      .padStart(2, "0")}`;
  }

  if (/^#[0-9a-f]{3}$/i.test(color)) {
    const expanded = color
      .slice(1)
      .split("")
      .map((character) => character + character)
      .join("");

    return `#${expanded}${Math.round(safeAlpha * 255)
      .toString(16)
      .padStart(2, "0")}`;
  }

  return color;
}

/**
 * Auth palette adapter.
 *
 * It keeps the small, stable API used by LoginScreen, RegisterScreen and
 * AuthLayout while resolving token aliases from the active app theme.
 */
export function useAuthTheme() {
  const { colors, resolvedMode } = useTheme();

  return useMemo(() => {
    const dark = resolvedMode === "dark";
    const text = colors.text;

    const primary =
      pick(colors, ["primary", "green", "accent", "brand"]) ??
      pick(colors, ["ringStand"]) ??
      text;

    const surface =
      pick(colors, ["surface", "surfaceAlt", "card", "surfaceElevated"]) ??
      colors.background;

    const danger =
      pick(colors, ["red", "danger", "error", "destructive"]) ??
      (dark ? "#FF7188" : "#C53B52");

    return {
      dark,
      background: colors.background,
      surface,
      text,
      textSecondary:
        pick(colors, ["textSecondary", "textMuted", "secondaryText", "muted"]) ??
        withAlpha(text, dark ? 0.68 : 0.64),
      border:
        pick(colors, ["border", "glassBorder", "separator", "divider", "line"]) ??
        withAlpha(text, dark ? 0.15 : 0.13),
      primary,
      danger,
    };
  }, [colors, resolvedMode]);
}
