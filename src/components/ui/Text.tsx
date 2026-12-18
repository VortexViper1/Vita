
import React, { memo } from "react";
import {
  Text as RNText,
  TextProps as RNTextProps,
} from "react-native";

import { ColorKey } from "../../theme/colors";
import { useTheme } from "../../theme/ThemeProvider";
import {
  typography,
  TypographyVariant,
} from "../../theme/typography";

export type TextTone =
  | "primary"
  | "secondary"
  | "muted"
  | "accent";

const TONE_COLOR: Record<TextTone, ColorKey> = {
  primary: "text",
  secondary: "textSecondary",
  muted: "textMuted",
  accent: "primary",
};

/**
 * Large display text is capped to protect layouts while retaining
 * accessibility font scaling. Body-sized text is never capped.
 */
const LARGE_TEXT_CAP = 1.3;

const CAPPED_VARIANTS: readonly TypographyVariant[] = [
  "display",
  "heading1",
  "metric",
  "metricSmall",
];

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
}

/**
 * Vīta's shared typography component.
 *
 * - Typography comes from the central type scale.
 * - Colors come from semantic theme tones.
 * - Accessibility font scaling remains enabled.
 * - Large display variants have a controlled maximum scale.
 * - Native Text props and nested Text composition are preserved.
 */
function TextComponent({
  variant = "body",
  tone = "primary",
  style,
  maxFontSizeMultiplier,
  ...props
}: TextProps) {
  const { colors } = useTheme();

  const isCapped = CAPPED_VARIANTS.includes(variant);

  const effectiveMaxFontSizeMultiplier = isCapped
    ? Math.min(
        maxFontSizeMultiplier ?? LARGE_TEXT_CAP,
        LARGE_TEXT_CAP,
      )
    : maxFontSizeMultiplier;

  return (
    <RNText
      {...props}
      maxFontSizeMultiplier={effectiveMaxFontSizeMultiplier}
      style={[
        typography[variant],
        { color: colors[TONE_COLOR[tone]] },
        style,
      ]}
    />
  );
}

export const Text = memo(TextComponent);

export default Text;
