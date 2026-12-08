// Story 10.18 – törölt sor visszavonása a rögzítő táblákban (Gyors rögzítés, képes import).
// Tiszta függvények: a komponens egy veremben tartja a törölt sorokat az eredeti helyükkel.

export type Removed<T> = { row: T; index: number };

/** Kiveszi a `key` kulcsú sort; visszaadja az új listát és a visszavonáshoz kellő bejegyzést. */
export function removeRowWithUndo<T extends { key: string }>(
  rows: T[],
  key: string
): { rows: T[]; removed: Removed<T> | null } {
  const index = rows.findIndex((r) => r.key === key);
  if (index < 0) return { rows, removed: null };
  return { rows: [...rows.slice(0, index), ...rows.slice(index + 1)], removed: { row: rows[index], index } };
}

/** Visszateszi a sort az eredeti helyére (ha a lista azóta rövidebb, a végére). */
export function restoreRow<T extends { key: string }>(rows: T[], removed: Removed<T>): T[] {
  if (rows.some((r) => r.key === removed.row.key)) return rows;
  const at = Math.min(Math.max(removed.index, 0), rows.length);
  return [...rows.slice(0, at), removed.row, ...rows.slice(at)];
}
