import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWeeks, clock, competitionWeekTrips, demoLadder, nextNoviceBonus, placeSelf, riderPosition } from "./home";
import { normalizeSlot, slotVariants, SLOTS, writeSlot } from "./slots";
import { myStanding, rankStandings } from "./standings";

const base = { compStart: "2026-11-24", compEnd: "2027-01-15", today: "2026-12-01", testing: false, hours: {} };

test("第 1 週的 11/23 不算外送王，11/24 起才算", () => {
  const w = buildWeeks({ ...base, currentMonday: "2026-11-23", reports: [{ report_date: "2026-11-23", trips: 9 }, { report_date: "2026-11-24", trips: 5 }] });
  assert.equal(w.length, 1);
  assert.equal(w[0].no, 1);
  assert.equal(w[0].label, "11/23–11/29");
  assert.equal(w[0].trips, 5);
});

test("組員頁本週趟數：第一週從 11/24 算，跟學員首頁一致；第二週起整週都算", () => {
  const firstWeek = Array.from({ length: 7 }, (_, i) => `2026-11-${23 + i}`);
  const reports = [{ report_date: "2026-11-23", trips: 3 }, { report_date: "2026-11-24", trips: 18 }, { report_date: "2026-11-30", trips: 7 }];
  assert.equal(competitionWeekTrips(reports, firstWeek, base.compStart, base.compEnd, false), 18);
  assert.equal(competitionWeekTrips(reports, firstWeek, base.compStart, base.compEnd, false), buildWeeks({ ...base, currentMonday: "2026-11-23", reports })[0].trips);
  assert.equal(competitionWeekTrips(reports, ["2026-11-30"], base.compStart, base.compEnd, false), 7);
  assert.equal(competitionWeekTrips(reports, firstWeek, base.compStart, base.compEnd, true), 21);
});

test("測試中不分日期都算", () => {
  const w = buildWeeks({ ...base, testing: true, currentMonday: "2026-11-23", reports: [{ report_date: "2026-11-23", trips: 9 }] });
  assert.equal(w[0].trips, 9);
});

test("每週分開算趟數、工時、時薪", () => {
  const w = buildWeeks({
    ...base,
    currentMonday: "2026-11-30",
    reports: [{ report_date: "2026-11-25", trips: 4 }, { report_date: "2026-11-30", trips: 6 }],
    hours: { "2026-11-30": { uber: 120, job: 60, income: 600 } },
  });
  assert.deepEqual(w.map((x) => x.trips), [4, 6]);
  assert.equal(w[1].minutes, 180);
  assert.equal(w[1].rate, 300);
});

test("本週收入：加總有填的日子；都沒填是 null，填 0 算 0", () => {
  const week = (hours: Record<string, { uber: number; job: number; income: number | null }>) => buildWeeks({ ...base, currentMonday: "2026-11-23", reports: [], hours })[0].income;
  assert.equal(week({}), null);
  assert.equal(week({ "2026-11-24": { uber: 60, job: 0, income: null } }), null);
  assert.equal(week({ "2026-11-24": { uber: 60, job: 0, income: 0 } }), 0);
  assert.equal(week({ "2026-11-24": { uber: 60, job: 0, income: 1320 }, "2026-11-25": { uber: 60, job: 0, income: 2600 } }), 3920);
});

test("比賽結束後週次停在最後一週", () => {
  const w = buildWeeks({ ...base, currentMonday: "2027-02-01", reports: [] });
  assert.equal(w.at(-1)!.monday, "2027-01-11");
});

test("獎金提醒：離得最近的一項", () => {
  assert.deepEqual(nextNoviceBonus(0), { gap: 1, amount: 200, at: 1 });
  assert.deepEqual(nextNoviceBonus(37), { gap: 3, amount: 800, at: 40 });
  assert.deepEqual(nextNoviceBonus(40), { gap: 40, amount: 1600, at: 80 });
  assert.equal(nextNoviceBonus(80), null);
});

test("展示學員只在自己畫面上算名次", () => {
  const rows = rankStandings([
    { member_id: "a", name: "甲", group_no: 1, total: 10, last_report_at: "2026-11-24T01:00:00Z" },
    { member_id: "b", name: "乙", group_no: 1, total: 5, last_report_at: "2026-11-24T01:00:00Z" },
  ]);
  const me = placeSelf(rows, { id: "x", name: "示範", group_no: 4 }, 7, "2026-11-24T02:00:00Z");
  assert.equal(me.find((r) => r.member_id === "x")?.rank, 2);
  assert.equal(rows.length, 2);
});

test("錄影用假名次：展示新手 18 趟是第 5 名、再 3 趟超過第 4 名；多跑會升名次", () => {
  const me = { id: "demo", name: "展示新手", group_no: 4 };
  const s = myStanding(demoLadder(me, 18), "demo", 15);
  assert.equal(s.kind, "in");
  if (s.kind === "in") {
    assert.equal(s.rank, 5);
    assert.equal(s.toPassAhead, 3);
    assert.equal(s.qualified, true);
  }
  const up = myStanding(demoLadder(me, 23), "demo", 15);
  if (up.kind === "in") {
    assert.equal(up.rank, 4);
    assert.equal(up.toPassAhead, 4);
  }
  // 同分排在假名單後面：剛好 20 趟還是第 5 名
  const tie = myStanding(demoLadder(me, 20), "demo", 15);
  if (tie.kind === "in") assert.equal(tie.rank, 5);
});

test("時段改名：舊名字讀成新名字，寫入在資料庫改名前後都有效", () => {
  assert.equal(SLOTS[4], "其他時間");
  assert.equal(normalizeSlot("非餐期"), "其他時間");
  assert.equal(normalizeSlot("午餐"), "午餐");
  assert.equal(writeSlot("其他時間"), "非餐期");
  assert.equal(writeSlot("午餐"), "午餐");
  assert.deepEqual(slotVariants("其他時間"), ["其他時間", "非餐期"]);
});

test("工時顯示與小騎士位置", () => {
  assert.equal(clock(190), "3:10");
  assert.equal(clock(45), "0:45");
  assert.equal(riderPosition(0, null), 8);
  assert.ok(riderPosition(12, 3) > riderPosition(3, 12));
  assert.ok(riderPosition(1000, 1) <= 72);
});

test("第一週的工時、收入、時薪也從 11/24 起算，11/23 的趟數另計", () => {
  const w = buildWeeks({
    ...base,
    today: "2026-11-25",
    currentMonday: "2026-11-23",
    reports: [{ report_date: "2026-11-23", trips: 3 }, { report_date: "2026-11-24", trips: 5 }],
    hours: { "2026-11-23": { uber: 60, job: 0, income: 45 }, "2026-11-24": { uber: 120, job: 0, income: 600 } },
  })[0];
  assert.equal(w.trips, 5);
  assert.equal(w.preTrips, 3);
  assert.equal(w.minutes, 120);
  assert.equal(w.income, 600);
  assert.equal(w.rate, 300);
  assert.equal(w.from, "2026-11-24");
  assert.equal(w.to, "2026-11-25");
});

test("每週補貼：算進補的那兩週，照外送時間比例；開跑前只記金額；時薪含補貼；未滿 30 分鐘不算時薪", () => {
  const w = buildWeeks({
    compStart: "2026-11-24",
    compEnd: "2027-01-15",
    currentMonday: "2026-12-07",
    testing: false,
    today: "2026-12-08",
    reports: [],
    hours: {
      "2026-11-20": { uber: 120, job: 0, income: 300 }, // 開跑前
      "2026-11-24": { uber: 120, job: 0, income: 400 },
      "2026-11-30": { uber: 240, job: 0, income: 600 },
      "2026-12-08": { uber: 10, job: 0, income: 100 },
    },
    subsidies: [
      // 補 11/16～11/29：開跑前 120 分、開跑後 120 分 → 一半分到第 1 週
      { id: 1, income_date: "2026-12-03", amount: 400, note: "", cover_from: "2026-11-16" },
      // 12/10 入帳、預設補 11/23～12/6：第 1 週 120 分、第 2 週 240 分
      { id: 2, income_date: "2026-12-10", amount: 300, note: "", cover_from: null },
    ],
  });
  assert.equal(w[0].extra, 300); // 200＋100
  assert.equal(w[0].rate, 350); // (400＋300) ÷ 2 小時
  assert.equal(w[0].extraFor, "補 11/16～11/29、補 11/23～12/6");
  assert.equal(w[1].extra, 200);
  assert.equal(w[1].rate, 200); // (600＋200) ÷ 4 小時
  assert.equal(w[2].extra, 0);
  assert.equal(w[2].rate, null); // 10 分鐘
  assert.equal(w[2].rateShort, true);
});
