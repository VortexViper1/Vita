
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";

import { layout } from "../../theme/spacing";

const ROW_SPRING = {
  damping: 20,
  stiffness: 150,
  mass: 0.8,
};

const AnimatedView = Animated.createAnimatedComponent(View);

/**
 * Two-column metric grid.
 *
 * Pass Metric tile children. Odd item counts retain their alignment
 * without stretching the final item across the entire row.
 */
export function TileGrid({
  children,
}: {
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  const items = React.Children.toArray(children);

  if (items.length === 0) {
    return null;
  }

  const rows: React.ReactNode[][] = [];

  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }

  return (
    <View style={styles.grid}>
      {rows.map((pair, rowIndex) => (
        <AnimatedView
          key={`row-${rowIndex}`}
          entering={
            reduceMotion
              ? undefined
              : FadeInDown
                  .delay(Math.min(rowIndex * 75, 375))
                  .duration(480)
                  .springify()
                  .damping(ROW_SPRING.damping)
                  .stiffness(ROW_SPRING.stiffness)
          }
          layout={
            reduceMotion
              ? undefined
              : LinearTransition.springify()
                  .damping(ROW_SPRING.damping)
                  .stiffness(ROW_SPRING.stiffness)
          }
          style={styles.row}
        >
          {pair.map((item, columnIndex) => (
            <View
              key={`tile-${rowIndex}-${columnIndex}`}
              style={styles.cell}
            >
              {item}
            </View>
          ))}

          {pair.length === 1 ? (
            <View
              key="empty-cell"
              style={styles.cell}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          ) : null}
        </AnimatedView>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    width: "100%",
    gap: layout.tileGap,
    marginTop: layout.tileGap,
  },
  row: {
    width: "100%",
    flexDirection: "row",
    alignItems: "stretch",
    gap: layout.tileGap,
  },
  cell: {
    flex: 1,
    minWidth: 0,
  },
});
