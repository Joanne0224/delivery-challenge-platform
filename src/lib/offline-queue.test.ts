import { test } from "node:test";
import assert from "node:assert/strict";
import { newRequestId, queueKey, sigOf, upsertQueue, type QueueItem } from "./offline-queue";

const report = (id: string, trips: number, known: string[] = ["none"]): QueueItem => ({
  id,
  kind: "report",
  key: queueKey("report", "2026-11-24", "午餐"),
  label: "午餐",
  payload: { date: "2026-11-24", slot: "午餐", trips, intent: "save" },
  known,
  savedAt: 1,
});

test("同一天同一時段只留最新一筆，舊內容記成已知", () => {
  const list = upsertQueue(upsertQueue([], report("a", 3)), report("b", 5));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "b");
  assert.deepEqual(list[0].known.sort(), ["3", "none"]);
});

test("不同時段分開存", () => {
  const other = { ...report("c", 2), key: queueKey("report", "2026-11-24", "晚餐") };
  assert.equal(upsertQueue([report("a", 3)], other).length, 2);
});

test("內容指紋", () => {
  assert.equal(sigOf("report", { date: "d", slot: "午餐", trips: 7, intent: "save" }), "7");
  assert.equal(sigOf("hours", { date: "d", uber_h: "3", uber_m: "10", job_h: "", job_m: "", income: "980" }), "190|0|980");
});

test("唯一編號格式", () => {
  assert.match(newRequestId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(newRequestId(), newRequestId());
});
