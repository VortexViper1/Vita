
import { useWindowDimensions } from "react-native";

import { layout } from "../../theme/spacing";

const MIN_STACK_SIZE = 160;
const MAX_STACK_SIZE = 520;

export function useStackSize(): number {
  const { width } = useWindowDimensions();

  const availableWidth = Math.max(
    0,
    Math.min(width, layout.maxContentWidth) -
      layout.screenPadding * 2,
  );

  return Math.min(
    MAX_STACK_SIZE,
    Math.max(
      Math.min(MIN_STACK_SIZE, availableWidth),
      availableWidth,
    ),
  );
}
