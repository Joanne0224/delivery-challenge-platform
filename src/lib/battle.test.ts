import { test } from "node:test";
import assert from "node:assert/strict";
import { battleText, buildBattle, type BattlePerson } from "./battle";

const groups = [
  { no: 1, name: "第一組" },
  { no: 2, name: "第二組" },
];
const p = (id: string, group_no: number, trips: number, lastAt: string | null, extra: Partial<BattlePerson> = {}): BattlePerson => ({ id, name: `學員${id}`, group_no, competes: true, trips, lastAt, reported: trips > 0, ...extra });
const people = [
  p("A", 1, 10, "2026-11-25T10:00:00Z"),
  p("B", 2, 10, "2026-11-25T09:00:00Z"), // 同分，先回報
  p("C", 2, 7, "2026-11-25T08:00:00Z"),
  p("D", 1, 12, "2026-11-25T11:00:00Z", { competes: false }), // 不參加排名：不上今日之星
  p("E", 1, 0, null, { reported: true }), // 只填了工作卡
  p("F", 2, 0, null),
];

test("今日之星前 3 名，同分先回報的排前面；不參加排名的不上", () => {
  const b = buildBattle({ date: "2026-11-25", asOf: "21:30", frozen: false, people, groups, badges: [] });
  assert.deepEqual(b.stars?.map((s) => s.name), ["學員B", "學員A", "學員C"]);
  assert.equal(b.total, 39);
  assert.equal(b.reported, 5);
  assert.equal(b.members, 6);
  assert.deepEqual(b.groups?.map((g) => [g.name, g.trips, g.members]), [["第一組", 22, 3], ["第二組", 17, 3]]);
});

test("戰報文字", () => {
  const b = buildBattle({ date: "2026-11-25", asOf: "21:30", frozen: false, people, groups, badges: [{ name: "學員A", title: "起步" }] });
  assert.equal(
    battleText(b),
    [
      "📣 今日戰報｜11/25（三） 截至 21:30",
      "🛵 全體 39 趟・回報 5／6 人",
      "👥 各組今天趟數",
      "1. 第一組 22 趟（3 人）",
      "2. 第二組 17 趟（3 人）",
      "⭐ 今日之星：🥇學員B 10 趟、🥈學員A 10 趟、🥉學員C 7 趟",
      "🏅 新徽章：學員A「起步」",
      "每天一趟，越跑越近 🛵",
    ].join("\n"),
  );
});

test("蓋牌中只留今天回報人數", () => {
  const b = buildBattle({ date: "2026-11-25", asOf: "21:30", frozen: true, people, groups, badges: [] });
  assert.equal(b.total, null);
  assert.equal(b.stars, null);
  assert.equal(b.groups, null);
  assert.equal(battleText(b), ["📣 今日戰報｜11/25（三） 截至 21:30", "✅ 今天回報 5／6 人", "🙈 蓋牌中，名次和趟數結業典禮見分曉！", "每天一趟，越跑越近 🛵"].join("\n"));
});
