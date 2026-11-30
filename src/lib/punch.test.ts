import { test } from "node:test";
import assert from "node:assert/strict";
import { closedMinutes, elapsedClock, isManual, overlapsAny, parseSessionEdit, sessionCap, sessionMinutes, taipeiDate, taipeiHM, type PunchSession } from "./punch";

const T = (s: string) => Date.parse(s); // 用 +08:00 寫台灣時間

test("自動收工時間＝開始那天的隔天 04:00（台灣時間）", () => {
  assert.equal(sessionCap("2026-11-27"), T("2026-11-28T04:00:00+08:00"));
});

test("分鐘數四捨五入；跨午夜算開始那天", () => {
  assert.equal(sessionMinutes(T("2026-11-27T22:00:00+08:00"), T("2026-11-28T01:30:29+08:00")), 210);
  assert.equal(sessionMinutes(T("2026-11-27T22:00:00+08:00"), T("2026-11-27T22:00:31+08:00")), 1);
  assert.equal(taipeiDate(T("2026-11-28T01:30:00+08:00")), "2026-11-28");
  assert.equal(taipeiHM(T("2026-11-27T18:05:00+08:00")), "18:05");
});

test("計時中寫法 1:23", () => {
  assert.equal(elapsedClock(83 * 60_000 + 59_000), "1:23");
  assert.equal(elapsedClock(13 * 3600_000), "13:00");
});

const S = (id: number, date: string, a: string, b: string | null, auto = false): PunchSession => ({ id, work_date: date, started_at: new Date(T(a)).toISOString(), ended_at: b ? new Date(T(b)).toISOString() : null, auto_closed: auto });

test("各段加總、手動標記", () => {
  const list = [
    S(1, "2026-11-27", "2026-11-27T11:00:00+08:00", "2026-11-27T13:00:00+08:00"),
    S(2, "2026-11-27", "2026-11-27T22:00:00+08:00", "2026-11-28T00:30:00+08:00"),
    S(3, "2026-11-28", "2026-11-28T10:00:00+08:00", null),
  ];
  assert.equal(closedMinutes(list, "2026-11-27"), 270);
  assert.equal(closedMinutes(list, "2026-11-28"), 0); // 還在計時的不算
  assert.equal(isManual(list, "2026-11-27", 270), false);
  assert.equal(isManual(list, "2026-11-27", 300), true);
  assert.equal(isManual(list, "2026-11-28", 60), false); // 沒有收工的段：不標手動
  assert.equal(isManual([], "2026-11-26", 120), false); // 沒打卡、直接填：不標手動
});

test("改一段：收工比開始早＝隔天；最晚隔天 04:00；不能是未來", () => {
  const now = T("2026-11-28T12:00:00+08:00");
  const ok = parseSessionEdit("2026-11-27", "22:00", "01:15", now);
  assert.deepEqual(ok, { ok: true, start: T("2026-11-27T22:00:00+08:00"), end: T("2026-11-28T01:15:00+08:00") });
  assert.equal(parseSessionEdit("2026-11-27", "22:00", "04:00", now).ok, true);
  assert.equal(parseSessionEdit("2026-11-27", "22:00", "04:30", now).ok, false);
  assert.equal(parseSessionEdit("2026-11-28", "10:00", "13:00", now).ok, false); // 還沒到
  assert.equal(parseSessionEdit("2026-11-27", "10:00", "10:00", now).ok, false); // 同時間＝隔天 10:00，超過 04:00 不收
  assert.equal(parseSessionEdit("2026-11-27", "25:00", "10:00", now).ok, false);
});

test("同一個人的各段不能重疊；還在計時的那段算到現在", () => {
  const now = T("2026-11-28T12:00:00+08:00");
  const others = [
    { started_at: "2026-11-27T03:00:00.000Z", ended_at: "2026-11-27T05:00:00.000Z" }, // 11:00–13:00
    { started_at: "2026-11-28T02:00:00.000Z", ended_at: null }, // 10:00 起計時中
  ];
  const at = (s: string) => T(`${s}+08:00`);
  assert.equal(overlapsAny(at("2026-11-27T13:00:00"), at("2026-11-27T15:00:00"), others, now), false); // 剛好接著
  assert.equal(overlapsAny(at("2026-11-27T12:30:00"), at("2026-11-27T15:00:00"), others, now), true);
  assert.equal(overlapsAny(at("2026-11-27T09:00:00"), at("2026-11-27T14:00:00"), others, now), true); // 整段包住
  assert.equal(overlapsAny(at("2026-11-27T22:00:00"), at("2026-11-28T02:00:00"), others, now), false);
  assert.equal(overlapsAny(at("2026-11-27T22:00:00"), at("2026-11-28T10:30:00"), others, now), true); // 碰到計時中那段
});

test("改一段：收工不能是未來（差一分鐘也不行）", () => {
  const now = T("2026-11-28T12:00:30+08:00");
  assert.equal(parseSessionEdit("2026-11-28", "10:00", "12:00", now).ok, true);
  assert.equal(parseSessionEdit("2026-11-28", "10:00", "12:01", now).ok, false);
});
