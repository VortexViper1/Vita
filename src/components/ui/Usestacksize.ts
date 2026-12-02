
import { useWindowDimensions } from "react-native";

import { layout } from "../../theme/spacing";

const MIN_STACK_SIZE = 160;

export function useStackSize(): number {
  const { width } = useWindowDimensions();

  const availableWidth =
    Math.min(width, layout.maxContentWidth) -
    layout.screenPadding * 2;

  return Math.max(MIN_STACK_SIZE, availableWidth);
}
