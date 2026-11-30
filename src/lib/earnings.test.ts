import { test } from "node:test";
import assert from "node:assert/strict";
import { hourlyRate, needsIncome, parseIncome, weekEarnings, type EarnDay } from "./earnings";

test("時薪：收入 ÷ 上線時間，四捨五入到元；上線 0 或沒填收入不算", () => {
  assert.equal(hourlyRate(1000, 240), 250);
  assert.equal(hourlyRate(1000, 210), 286); // 285.7
  assert.equal(hourlyRate(0, 120), 0);
  assert.equal(hourlyRate(500, 0), null);
  assert.equal(hourlyRate(null, 120), null);
});

test("本週：只算上線時間和收入都有填的日子", () => {
  const days: EarnDay[] = [
    { date: "2026-11-23", trips: 10, uber: 240, income: 1200 }, // 完整
    { date: "2026-11-24", trips: 8, uber: 180, income: null }, // 收入沒填
    { date: "2026-11-25", trips: 6, uber: 0, income: 700 }, // 上線時間沒填
    { date: "2026-11-26", trips: 0, uber: 0, income: null }, // 沒跑
    { date: "2026-11-27", trips: 5, uber: 120, income: 600 }, // 完整
    { date: "2026-11-28", trips: 4, uber: 0, income: null }, // 今天還沒填，不算未填
  ];
  const w = weekEarnings(days, "2026-11-28");
  assert.equal(w.workDays, 5);
  assert.equal(w.completeDays, 2);
  assert.equal(w.income, 2500);
  assert.equal(w.rate, 300); // 1800 ÷ 6 小時
  assert.equal(w.perTrip, 120); // 1800 ÷ 15 趟
  assert.deepEqual(w.missing, ["2026-11-24", "2026-11-25"]);
});

test("沒有完整的日子：時薪、平均每趟都不顯示", () => {
  const w = weekEarnings([{ date: "2026-11-23", trips: 3, uber: 60, income: null }], "2026-11-24");
  assert.equal(w.rate, null);
  assert.equal(w.perTrip, null);
});

test("有趟數但收入或上線時間沒填 → 要提醒", () => {
  assert.equal(needsIncome({ date: "x", trips: 3, uber: 60, income: null }), true);
  assert.equal(needsIncome({ date: "x", trips: 3, uber: 0, income: 300 }), true);
  assert.equal(needsIncome({ date: "x", trips: 3, uber: 60, income: 0 }), false);
  assert.equal(needsIncome({ date: "x", trips: 0, uber: 0, income: null }), false);
});

test("收入欄：整數、不能負數、可以 0、空白是 null", () => {
  assert.equal(parseIncome("1,250"), 1250);
  assert.equal(parseIncome("0"), 0);
  assert.equal(parseIncome(" 800 元"), 800);
  assert.equal(parseIncome(""), null);
  assert.ok(Number.isNaN(parseIncome("-5")));
  assert.ok(Number.isNaN(parseIncome("12.5")));
});

test("補貼：每週時薪＝（外送收入＋補貼）÷ 外送時間，只算資料完整的日子；平均每趟不含補貼", () => {
  const days: EarnDay[] = [
    { date: "2026-11-24", trips: 10, uber: 300, income: 1000 },
    { date: "2026-11-25", trips: 4, uber: 0, income: 500 }, // 外送時間沒填，不算
  ];
  const w = weekEarnings(days, "2026-11-30", 500);
  assert.equal(w.extra, 500);
  assert.equal(w.income, 1500);
  assert.equal(w.rate, 300); // (1000+500)/5 小時
  assert.equal(w.perTrip, 100);
  assert.equal(weekEarnings(days, "2026-11-30").rate, 200);
  assert.equal(weekEarnings([], "2026-11-30", 800).rate, null); // 沒有外送時間就不算
});
