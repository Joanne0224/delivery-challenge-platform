import { test } from "node:test";
import assert from "node:assert/strict";
import { reportStreak } from "./streak";

test("今天有回報：從今天往回數", () => {
  assert.deepEqual(reportStreak(["2026-11-24", "2026-11-25", "2026-11-26"], "2026-11-26"), { days: 3, reportedToday: true });
});
test("今天還沒回報：從昨天數，不算斷掉", () => {
  assert.deepEqual(reportStreak(["2026-11-24", "2026-11-25"], "2026-11-26"), { days: 2, reportedToday: false });
});
test("中間斷一天就重算", () => {
  assert.equal(reportStreak(["2026-11-22", "2026-11-24", "2026-11-25"], "2026-11-25").days, 2);
});
test("昨天也沒回報＝0", () => {
  assert.equal(reportStreak(["2026-11-20"], "2026-11-26").days, 0);
});
test("同一天多個時段只算一天", () => {
  assert.equal(reportStreak(["2026-11-25", "2026-11-25", "2026-11-26"], "2026-11-26").days, 2);
});
