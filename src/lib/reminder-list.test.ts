import { test } from "node:test";
import assert from "node:assert/strict";
import { reminderText } from "./reminder-list";

const groups = [
  { no: 2, name: "第二組" },
  { no: 1, name: "第一組" },
];
const dl = { date: "11/30（一）", time: "中午 12:00" };

test("還沒回報：依組別排列，最後兩行提醒和期限", () => {
  const text = reminderText("unreported", [
    { name: "王小明", group_no: 2 },
    { name: "李大華", group_no: 1 },
    { name: "陳美美", group_no: 1 },
    { name: "林新人", group_no: null },
  ], groups, "2026-11-23", "2026-11-29", dl);
  assert.equal(
    text,
    [
      "📣 週末提醒｜這週（11/23～11/29）還沒回報的夥伴",
      "第一組：李大華、陳美美",
      "第二組：王小明",
      "待分組：林新人",
      "跑了幾趟、外送多久，記得回報＋填工作卡喔！",
      "⏰ 可以補到 11/30（一）中午 12:00 🛵",
    ].join("\n"),
  );
});

test("沒有人時寫大家都回報了", () => {
  assert.equal(reminderText("unreported", [], groups, "2026-11-30", "2026-12-06", dl), "🎉 這週（11/30～12/6）大家都回報了！");
});

test("收入未填用不同標題", () => {
  const text = reminderText("income", [{ name: "王小明", group_no: 2 }], groups, "2026-11-23", "2026-11-29", dl);
  assert.match(text, /^💰 收入提醒｜這週（11\/23～11\/29）/);
  assert.match(text, /第二組：王小明/);
});

test("名單有人收入填 0：改成收入確認", () => {
  const text = reminderText("income", [{ name: "王小明", group_no: 2, zero: true }], groups, "2026-11-23", "2026-11-29", dl);
  assert.equal(
    text,
    [
      "💰 收入確認｜這週（11/23～11/29）有外送時間、外送收入是 0 或還沒填的夥伴",
      "第二組：王小明",
      "請確認工作卡的外送收入（照抄 Uber App）；真的沒接到單、已經填 0 的就不用改！",
      "⏰ 可以補到 11/30（一）中午 12:00 🛵",
    ].join("\n"),
  );
});
