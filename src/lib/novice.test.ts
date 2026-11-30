import { test } from "node:test";
import assert from "node:assert/strict";
import { computeNovice } from "./novice";

const base = { days: 20, target: 80 };

test("起始趟數＋設定後的回報；設定前和截止後的不算", () => {
  const p = computeNovice({
    ...base,
    registeredOn: "2026-11-20",
    startTrips: 10,
    startAsOf: "2026-11-23",
    reports: [
      { report_date: "2026-11-23", trips: 99 }, // 已含在起始趟數裡
      { report_date: "2026-11-24", trips: 5 },
      { report_date: "2026-12-10", trips: 3 }, // 截止日當天，算
      { report_date: "2026-12-11", trips: 50 }, // 截止後，不算
    ],
    today: "2026-11-25",
  });
  assert.equal(p.deadline, "2026-12-10");
  assert.equal(p.done, 18);
  assert.equal(p.remaining, 62);
  assert.equal(p.daysLeft, 16);
  assert.equal(p.perDay, 4);
  assert.equal(p.status, "behind"); // 第 6 天應有 24 趟
});

test("跟得上", () => {
  const p = computeNovice({ ...base, registeredOn: "2026-11-24", startTrips: 0, startAsOf: "2026-11-23", reports: [{ report_date: "2026-11-24", trips: 4 }], today: "2026-11-24" });
  assert.equal(p.status, "on_track");
});

test("先設定、之後才註冊：從註冊日起算", () => {
  const p = computeNovice({ ...base, registeredOn: "2026-11-26", startTrips: 0, startAsOf: "2026-11-21", reports: [{ report_date: "2026-11-25", trips: 7 }, { report_date: "2026-11-26", trips: 2 }], today: "2026-11-26" });
  assert.equal(p.done, 2);
});

test("達標", () => {
  const p = computeNovice({ ...base, registeredOn: "2026-11-20", startTrips: 70, startAsOf: "2026-11-23", reports: [{ report_date: "2026-11-24", trips: 10 }], today: "2026-11-24" });
  assert.equal(p.status, "done");
});

test("過了截止日沒達標", () => {
  const p = computeNovice({ ...base, registeredOn: "2026-11-01", startTrips: 30, startAsOf: "2026-11-23", reports: [], today: "2026-11-22" });
  assert.equal(p.status, "expired");
});

test("還沒註冊 Uber", () => {
  assert.equal(computeNovice({ ...base, registeredOn: null, startTrips: 0, startAsOf: null, reports: [], today: "2026-11-24" }).status, "not_registered");
});
