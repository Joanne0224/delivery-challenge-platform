import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, coverOptions, defaultCoverFrom, partsLabel, subsidyByWeek, validCover, type SubsidyRow } from "./subsidy";

const counts = (d: string) => d >= "2026-11-24" && d <= "2027-01-15";
const row = (over: Partial<SubsidyRow> = {}): SubsidyRow => ({ id: 1, income_date: "2026-12-10", amount: 1000, note: "Uber 保障補貼", cover_from: null, ...over });

test("預設補入帳那週的前兩週：11/26 入帳 → 11/9～11/22", () => {
  assert.equal(defaultCoverFrom("2026-11-26"), "2026-11-09");
  assert.equal(defaultCoverFrom("2026-11-23"), "2026-11-09"); // 週一
  assert.equal(defaultCoverFrom("2026-11-29"), "2026-11-09"); // 週日
  const opts = coverOptions("2026-11-26");
  assert.equal(opts.length, 8);
  assert.equal(opts.at(-1)!.value, "2026-11-16"); // 最晚：上週＋這週
  assert.ok(opts.find((o) => o.value === "2026-11-09")!.label.includes("入帳前兩週"));
  assert.ok(validCover("2026-11-26", "2026-11-02"));
  assert.ok(!validCover("2026-11-26", "2026-11-23")); // 不能只補這週以後
  assert.ok(!validCover("2026-11-26", "2026-11-10")); // 不是週一
});

test("照兩週的外送時間比例分配，加起來等於補貼金額", () => {
  // 補 11/30～12/13：第一週 1 小時、第二週 2 小時
  const uber: Record<string, number> = { "2026-12-01": 60, "2026-12-08": 120 };
  const a = allocate(row({ cover_from: "2026-11-30", amount: 1000 }), (d) => uber[d] ?? 0, counts);
  assert.equal(a.from, "2026-11-30");
  assert.equal(a.to, "2026-12-13");
  assert.deepEqual(a.weeks, [
    { monday: "2026-11-30", amount: 333 },
    { monday: "2026-12-07", amount: 667 },
  ]);
  assert.equal(a.unallocated, 0);
});

test("開跑前的部分只記金額；沒有外送時間的那週分不到", () => {
  // 11/26 入帳，補 11/9～11/22：全部在開跑前
  const pre = allocate(row({ income_date: "2026-11-26", amount: 800 }), () => 120, counts);
  assert.deepEqual(pre.weeks, []);
  assert.equal(pre.unallocated, 800);
  // 補 11/16～11/29：11/16～11/22 開跑前、11/23 也在開跑前，11/24 起算
  const uber: Record<string, number> = { "2026-11-20": 120, "2026-11-23": 60, "2026-11-25": 60 };
  const half = allocate(row({ income_date: "2026-12-03", cover_from: "2026-11-16", amount: 600 }), (d) => uber[d] ?? 0, counts);
  assert.deepEqual(half.weeks, [{ monday: "2026-11-23", amount: 150 }]); // 60 ÷ 240
  assert.equal(half.unallocated, 450);
  // 第一週沒有外送時間 → 全部分到第二週
  const one = allocate(row({ cover_from: "2026-11-30" }), (d) => (d === "2026-12-09" ? 90 : 0), counts);
  assert.deepEqual(one.weeks, [{ monday: "2026-12-07", amount: 1000 }]);
  // 兩週都沒有外送時間 → 全部只記金額
  const none = allocate(row(), () => 0, counts);
  assert.deepEqual(none.weeks, []);
  assert.equal(none.unallocated, 1000);
});

test("每週合計與來源標示", () => {
  const rows = [row({ id: 1, cover_from: "2026-11-30", amount: 400 }), row({ id: 2, income_date: "2026-12-24", cover_from: "2026-12-07", amount: 300 })];
  const m = subsidyByWeek(rows, () => 60, counts);
  assert.equal(m.get("2026-11-30")!.amount, 200);
  assert.equal(m.get("2026-12-07")!.amount, 350); // 200＋150
  assert.equal(m.get("2026-12-14")!.amount, 150);
  assert.equal(partsLabel(m.get("2026-12-07")!.parts), "補 11/30～12/13、補 12/7～12/20");
});
