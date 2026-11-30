import { test } from "node:test";
import assert from "node:assert/strict";
import { isWeekendNudgeTime } from "./weekend-nudge";

const at = (s: string) => Date.parse(s + "+08:00");

test("週六、週日 20:00 以後才提醒", () => {
  assert.equal(isWeekendNudgeTime(at("2026-11-28T19:59:00")), false); // 週六 19:59
  assert.equal(isWeekendNudgeTime(at("2026-11-28T20:00:00")), true); // 週六 20:00
  assert.equal(isWeekendNudgeTime(at("2026-11-29T23:30:00")), true); // 週日 23:30
  assert.equal(isWeekendNudgeTime(at("2026-11-30T00:10:00")), false); // 週一凌晨
  assert.equal(isWeekendNudgeTime(at("2026-11-27T21:00:00")), false); // 週五晚上
});
