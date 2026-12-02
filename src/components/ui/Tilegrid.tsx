
import React from "react";
import { StyleSheet, View } from "react-native";

import { layout } from "../../theme/spacing";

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
        <View key={`row-${rowIndex}`} style={styles.row}>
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
        </View>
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
