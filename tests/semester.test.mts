import assert from "node:assert/strict";
import test from "node:test";
import { getSemesterFromDate } from "../lib/semester.ts";

test("maps calendar months onto the ROC academic year and semester", () => {
  const cases: [string, number, number][] = [
    ["2025-08-01", 114, 1],
    ["2025-12-15", 114, 1],
    ["2026-01-20", 114, 1], // January still belongs to the first semester
    ["2026-02-10", 114, 2],
    ["2026-07-31", 114, 2],
    ["2026-08-01", 115, 1],
  ];
  for (const [iso, year, sem] of cases) {
    const [y, m, d] = iso.split("-").map(Number);
    assert.deepEqual(
      getSemesterFromDate(new Date(y, m - 1, d)),
      { year, sem },
      iso,
    );
  }
});
