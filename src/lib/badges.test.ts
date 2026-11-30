import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_KING_THRESHOLDS, earnedAsNew, hoursBadges, kingBadges, kingThresholds, newlyEarned, nextBadge, noviceBadges, unseenBadges } from "./badges";

test("新手里程碑：第一趟、20、40、60、80", () => {
  const b = noviceBadges(37, 80);
  assert.deepEqual(b.map((x) => x.earned), [true, true, false, false, false]);
  assert.equal(b[2].gap, 3);
  assert.equal(b[4].title, "80 趟");
  assert.deepEqual(noviceBadges(0, 80).map((x) => x.earned), [false, false, false, false, false]);
});

test("工時徽章算次數", () => {
  const [day, week] = hoursBadges([480, 479, 600, 0], [40 * 60, 39 * 60], 8, 40);
  assert.equal(day.earned, true);
  assert.equal(day.times, 2);
  assert.equal(week.times, 1);
  assert.equal(hoursBadges([], [], 8, 40)[0].earned, false);
});

test("外送王累計徽章與下一個", () => {
  const b = kingBadges(160, DEFAULT_KING_THRESHOLDS);
  assert.deepEqual(b.map((x) => x.earned), [true, true, false, false, false, false]);
  assert.equal(nextBadge(b)?.title, "拚勁");
  assert.equal(nextBadge(b)?.gap, 140);
  assert.equal(b[5].sub, "1,000 趟");
  assert.equal(nextBadge(kingBadges(1000, DEFAULT_KING_THRESHOLDS)), null);
});

test("設定的門檻不合格就用預設", () => {
  assert.deepEqual(kingThresholds([10, 20, 30, 40, 50, 60]), [10, 20, 30, 40, 50, 60]);
  assert.deepEqual(kingThresholds([10, 5, 30, 40, 50, 60]), DEFAULT_KING_THRESHOLDS);
  assert.deepEqual(kingThresholds(null), DEFAULT_KING_THRESHOLDS);
  assert.deepEqual(kingThresholds([1, 2]), DEFAULT_KING_THRESHOLDS);
});

test("剛拿到的徽章：只算跨過門檻那次，一次可以兩枚", () => {
  const t = DEFAULT_KING_THRESHOLDS;
  const got = newlyEarned(kingBadges(48, t), kingBadges(52, t));
  assert.deepEqual(got.map((b) => b.title), ["起步"]);
  assert.equal(got[0].cheer, "起步！再 98 趟拿『穩定』");
  assert.equal(newlyEarned(kingBadges(52, t), kingBadges(60, t)).length, 0);
  assert.deepEqual(newlyEarned(noviceBadges(0, 80), noviceBadges(21, 80)).map((b) => b.title), ["第一趟", "20 趟"]);
  const [h] = newlyEarned(hoursBadges([470], [], 8, 40), hoursBadges([480], [], 8, 40));
  assert.equal(h.title, "8 小時達人");
});

test("補發慶祝：已拿到的全部，扣掉看過的", () => {
  const all = earnedAsNew([...kingBadges(160, DEFAULT_KING_THRESHOLDS), ...noviceBadges(5, 80)]);
  assert.deepEqual(all.map((b) => b.title), ["起步", "穩定", "第一趟"]);
  assert.equal(all[1].cheer, "穩定！再 140 趟拿『拚勁』");
  assert.deepEqual(unseenBadges(all, ["king-0", "novice-1"]).map((b) => b.id), ["king-1"]);
});
