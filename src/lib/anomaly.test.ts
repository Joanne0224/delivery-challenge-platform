import { test } from "node:test";
import assert from "node:assert/strict";
import { checkHours, checkTrips, DEFAULT_LIMITS as L, normalizeLimits } from "./anomaly";

const codes = (f: { code: string }[]) => f.map((x) => x.code);

test("趟數門檻：剛好不算，超過才跳", () => {
  assert.deepEqual(checkTrips([{ slot: "午餐", trips: 15 }], L), []);
  const f = checkTrips([{ slot: "午餐", trips: 30 }], L);
  assert.deepEqual(codes(f), ["slot_trips"]);
  assert.equal(f[0].question, "確定是 30 趟嗎？");
  assert.deepEqual(checkTrips([{ slot: "午餐", trips: 15 }, { slot: "晚餐", trips: 15 }, { slot: "宵夜", trips: 10 }], L), []);
  assert.deepEqual(codes(checkTrips([{ slot: "午餐", trips: 15 }, { slot: "晚餐", trips: 15 }, { slot: "宵夜", trips: 11 }], L)), ["day_trips"]);
});

test("工時門檻", () => {
  assert.deepEqual(checkHours({ uber: 14 * 60, job: 0, income: null }, L), []);
  assert.deepEqual(codes(checkHours({ uber: 14 * 60 + 1, job: 0, income: null }, L)), ["uber_hours"]);
  assert.deepEqual(checkHours({ uber: 10 * 60, job: 8 * 60, income: null }, L), []);
  assert.deepEqual(codes(checkHours({ uber: 10 * 60, job: 8 * 60 + 1, income: null }, L)), ["total_hours"]);
});

test("時薪：上線滿 1 小時才判斷，收入 0 不跳", () => {
  assert.deepEqual(checkHours({ uber: 59, job: 0, income: 5000 }, L), []);
  assert.deepEqual(codes(checkHours({ uber: 60, job: 0, income: 1001 }, L)), ["rate_high"]);
  assert.deepEqual(checkHours({ uber: 60, job: 0, income: 1000 }, L), []);
  assert.deepEqual(codes(checkHours({ uber: 120, job: 0, income: 90 }, L)), ["rate_low"]);
  assert.deepEqual(checkHours({ uber: 120, job: 0, income: 100 }, L), []);
  assert.deepEqual(checkHours({ uber: 120, job: 0, income: 0 }, L), []);
});

test("門檻設定：壞掉的值用預設", () => {
  assert.deepEqual(normalizeLimits(null), L);
  assert.equal(normalizeLimits({ slot_trips: 20, day_trips: -1, rate_low: "x" }).slot_trips, 20);
  assert.equal(normalizeLimits({ day_trips: -1 }).day_trips, 40);
});
