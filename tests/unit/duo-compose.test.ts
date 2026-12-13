import { describe, expect, it } from "vitest";
import { cells, swap } from "../../src/features/duo-compose";

describe("group photo layout", () => {
  it("covers the whole picture with whole-pixel cells for every layout and count", () => {
    for (const layout of ["grid", "columns", "rows"] as const) {
      for (let count = 1; count <= 4; count++) {
        const list = cells(count, layout, 937, 720);
        expect(list).toHaveLength(count);
        expect(list.reduce((area, cell) => area + cell.w * cell.h, 0)).toBe(937 * 720);
        for (const cell of list) expect(Object.values(cell).every(Number.isInteger)).toBe(true);
      }
    }
  });

  it("gives a lonely third person the whole bottom row", () => {
    expect(cells(3, "grid", 800, 600)[2]).toEqual({ x: 0, y: 300, w: 800, h: 300 });
  });

  it("swaps two places and ignores places that do not exist", () => {
    expect(swap(["a", "b", "c"], 0, 2)).toEqual(["c", "b", "a"]);
    expect(swap(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });
});
