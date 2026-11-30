import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReportDate, editDeadline, mondayOf, reportableDates, taipeiToday, type TimeRules } from "./uber-time";

const rules: TimeRules = {
  comp_start: "2026-11-24",
  comp_end: "2027-01-15",
  final_deadline: "2027-01-16T12:00:00+08:00",
  freeze_at: "2027-01-09T00:00:00+08:00",
  week_cutoff_hour: 4,
};
const tw = (s: string) => new Date(s + "+08:00");

test("台灣時間的今天", () => {
  assert.equal(taipeiToday(tw("2026-11-24T00:30:00")), "2026-11-24");
  assert.equal(taipeiToday(tw("2026-11-23T23:59:00")), "2026-11-23");
});

test("Uber 週從週一開始", () => {
  assert.equal(mondayOf("2026-11-23"), "2026-11-23");
  assert.equal(mondayOf("2026-11-24"), "2026-11-23");
  assert.equal(mondayOf("2026-11-29"), "2026-11-23"); // 週日
  assert.equal(mondayOf("2026-11-30"), "2026-11-30");
});

test("上一週的回報可以補、可以改到下週一中午 12:00", () => {
  assert.equal(editDeadline("2026-11-29", rules).toISOString(), tw("2026-11-30T12:00:00").toISOString());
  assert.equal(editDeadline("2026-11-23", rules).toISOString(), tw("2026-11-30T12:00:00").toISOString());
  assert.equal(checkReportDate("2026-11-29", tw("2026-11-30T05:00:00"), rules).ok, true);
  assert.equal(checkReportDate("2026-11-24", tw("2026-11-30T11:59:00"), rules).ok, true);
  assert.equal(checkReportDate("2026-11-29", tw("2026-11-30T12:00:00"), rules).ok, false);
  // 沒設定 week_lock_hour 也用 12；設定改了照設定
  assert.equal(editDeadline("2026-11-29", { ...rules, week_lock_hour: 10 }).toISOString(), tw("2026-11-30T10:00:00").toISOString());
  assert.equal(checkReportDate("2026-11-24", tw("2026-11-29T23:00:00"), rules).ok, true); // 當週補交
});

test("不能填未來", () => {
  assert.equal(checkReportDate("2026-11-25", tw("2026-11-24T23:59:00"), rules).ok, false);
});

test("1/15 的回報開放到 1/16 中午 12:00，1/16 以後不能填", () => {
  assert.equal(checkReportDate("2027-01-15", tw("2027-01-16T11:59:00"), rules).ok, true);
  assert.equal(checkReportDate("2027-01-15", tw("2027-01-16T12:00:00"), rules).ok, false);
  assert.equal(checkReportDate("2027-01-11", tw("2027-01-16T11:00:00"), rules).ok, true);
  assert.equal(checkReportDate("2027-01-16", tw("2027-01-16T11:00:00"), rules).ok, false);
});

test("可以回報的日期清單", () => {
  assert.deepEqual(reportableDates(tw("2026-11-25T10:00:00"), rules), ["2026-11-25", "2026-11-24", "2026-11-23"]);
  // 週一凌晨 2 點：上週還沒結算，週一當天也能填
  assert.equal(reportableDates(tw("2026-11-30T02:00:00"), rules).length, 8);
  // 週一 05:00：上一週還能補到中午 12:00
  assert.equal(reportableDates(tw("2026-11-30T05:00:00"), rules).length, 8);
  // 週一 12:00 以後只剩這週
  assert.deepEqual(reportableDates(tw("2026-11-30T12:00:00"), rules), ["2026-11-30"]);
});

test("日期列：這個 Uber 週的週一到週日，未來的不能選", async () => {
  const { uberWeekDays } = await import("./uber-time");
  const days = uberWeekDays(tw("2026-11-20T21:00:00"), rules); // 週五晚上
  assert.deepEqual(days.map((d) => d.value), ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"]);
  assert.deepEqual(days.map((d) => d.enabled), [true, true, true, true, true, false, false]);
  assert.equal(days.find((d) => d.isToday)?.value, "2026-11-20");
  // 週一凌晨 2 點：Uber 還沒換週，列的是上一週，週日可以補
  const mon = uberWeekDays(tw("2026-11-23T02:00:00"), rules);
  assert.equal(mon[0].value, "2026-11-16");
  assert.equal(mon[6].enabled, true);
  // 週一 04:00 以後換成新的一週
  assert.equal(uberWeekDays(tw("2026-11-23T05:00:00"), rules)[0].value, "2026-11-23");
});

test("日期列：週一 04:00～12:00 同時列上一週和這一週", async () => {
  const { reportDays } = await import("./uber-time");
  // 週一凌晨 2 點：還是上一週（只有七天）
  assert.equal(reportDays(tw("2026-11-30T02:00:00"), rules).length, 7);
  // 週一 05:00：上一週七天（late）＋這一週七天
  const mon = reportDays(tw("2026-11-30T05:00:00"), rules);
  assert.equal(mon.length, 14);
  assert.equal(mon[0].value, "2026-11-23");
  assert.deepEqual(mon.map((d) => d.late), [...Array(7).fill(true), ...Array(7).fill(false)]);
  assert.equal(mon.slice(0, 7).every((d) => d.enabled), true);
  assert.equal(mon[7].value, "2026-11-30");
  assert.equal(mon[7].isToday, true);
  // 週一中午 12:00：上一週鎖住，只剩這一週
  assert.equal(reportDays(tw("2026-11-30T12:00:00"), rules).length, 7);
  // 週二：只有這一週
  assert.equal(reportDays(tw("2026-12-01T09:00:00"), rules).length, 7);
  // 最後一週：1/18（一）早上不會再出現 1/11–1/15（1/16 12:00 已截止）
  assert.equal(reportDays(tw("2027-01-18T05:00:00"), rules).length, 7);
});

test("回報面板日期列：上一週一直列出來，鎖住的不能選", async () => {
  const { sheetDays } = await import("./uber-time");
  // 週一 05:00：上一週可補
  const mon = sheetDays(tw("2026-11-30T05:00:00"), rules);
  assert.equal(mon.length, 14);
  assert.equal(mon.slice(0, 7).every((d) => d.late && d.enabled), true);
  // 週一 12:00：上一週還在，但全部鎖住
  const noon = sheetDays(tw("2026-11-30T12:00:00"), rules);
  assert.equal(noon.length, 14);
  assert.equal(noon.slice(0, 7).some((d) => d.enabled), false);
  assert.equal(noon[7].value, "2026-11-30");
  assert.equal(noon[7].enabled, true);
  assert.equal(noon[8].enabled, false); // 明天還沒到
});

test("截止時間、還剩多久的寫法", async () => {
  const { deadlineParts, remainText } = await import("./uber-time");
  assert.deepEqual(deadlineParts(tw("2026-11-30T12:00:00")), { date: "11/30（一）", time: "中午 12:00" });
  assert.equal(remainText((2 * 60 + 34) * 60_000 + 5000), "2 小時 34 分");
  assert.equal(remainText(34 * 60_000), "34 分");
  assert.equal(remainText(2 * 3600_000), "2 小時");
  assert.equal(remainText(30_000), "不到 1 分");
  assert.equal(remainText((26 * 60 + 5) * 60_000), "1 天 2 小時");
});
