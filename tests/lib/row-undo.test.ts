import { describe, expect, it } from "vitest";
import { removeRowWithUndo, restoreRow, type Removed } from "@/lib/row-undo";

type R = { key: string; v: number };
const rows: R[] = [
  { key: "a", v: 1 },
  { key: "b", v: 2 },
  { key: "c", v: 3 },
  { key: "d", v: 4 },
];

describe("Story 10.18 – törölt sor visszavonása", () => {
  it("AC1: a törölt sor kikerül, és a bejegyzés megőrzi a sort és a helyét", () => {
    const { rows: next, removed } = removeRowWithUndo(rows, "b");
    expect(next.map((r) => r.key)).toEqual(["a", "c", "d"]);
    expect(removed).toEqual({ row: { key: "b", v: 2 }, index: 1 });
  });

  it("AC2: visszavonáskor a sor az eredeti helyére kerül, változatlan adatokkal", () => {
    const { rows: next, removed } = removeRowWithUndo(rows, "c");
    expect(restoreRow(next, removed!)).toEqual(rows);
  });

  it("AC3: több törlés egymás után fordított sorrendben visszavonható", () => {
    let cur = rows;
    const stack: Removed<R>[] = [];
    for (const k of ["a", "d", "b"]) {
      const r = removeRowWithUndo(cur, k);
      cur = r.rows;
      stack.push(r.removed!);
    }
    expect(cur.map((r) => r.key)).toEqual(["c"]);
    while (stack.length) cur = restoreRow(cur, stack.pop()!);
    expect(cur).toEqual(rows);
  });

  it("AC4: ismeretlen kulcs nem változtat; a már bent lévő sort nem duplázza; túl nagy hely → a végére", () => {
    expect(removeRowWithUndo(rows, "x")).toEqual({ rows, removed: null });
    expect(restoreRow(rows, { row: rows[0], index: 2 })).toBe(rows);
    expect(restoreRow([rows[0]], { row: rows[3], index: 9 }).map((r) => r.key)).toEqual(["a", "d"]);
  });
});
