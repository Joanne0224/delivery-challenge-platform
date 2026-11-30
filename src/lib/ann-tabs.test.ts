import { test } from "node:test";
import assert from "node:assert/strict";
import { isAdminRecent, splitStudentAnns } from "./ann-tabs";

const NOW = Date.parse("2026-11-29T12:00:00+08:00");
const daysAgo = (d: number) => new Date(NOW - d * 86400000).toISOString();
const ann = (id: string, d: number, read: boolean, important = false) => ({ id, read, important, publishedAt: daysAgo(d) });
const ids = (l: { id: string }[]) => l.map((a) => a.id);

test("沒看過的一律在最新消息，不管多舊", () => {
  const { latest, history } = splitStudentAnns([ann("old-unread", 10, false)], NOW);
  assert.deepEqual(ids(latest), ["old-unread"]);
  assert.deepEqual(ids(history), []);
});

test("3 天內發布的，看過也留在最新消息", () => {
  const { latest } = splitStudentAnns([ann("new-read", 2, true)], NOW);
  assert.deepEqual(ids(latest), ["new-read"]);
});

test("看過而且超過 3 天才進消息歷史，新的在前", () => {
  const { latest, history } = splitStudentAnns([ann("a", 5, true), ann("b", 9, true), ann("c", 4, true)], NOW);
  assert.deepEqual(ids(latest), []);
  assert.deepEqual(ids(history), ["c", "a", "b"]);
});

test("剛好 3 天前發布的還算 3 天內", () => {
  assert.deepEqual(ids(splitStudentAnns([ann("edge", 3, true)], NOW).latest), ["edge"]);
});

test("這次打開才按看過的，先留在最新消息", () => {
  const { latest, history } = splitStudentAnns([ann("x", 8, true)], NOW, new Set(["x"]));
  assert.deepEqual(ids(latest), ["x"]);
  assert.deepEqual(ids(history), []);
});

test("重要而且還沒看的固定在最上面；看過的重要照日期排", () => {
  const { latest } = splitStudentAnns([ann("new", 0, false), ann("imp-old", 6, false, true), ann("imp-read", 1, true, true), ann("mid", 1, false)], NOW);
  assert.deepEqual(ids(latest), ["imp-old", "new", "imp-read", "mid"]);
});

test("管理頁：7 天內完整顯示，更早的收成一行", () => {
  assert.equal(isAdminRecent(daysAgo(6), NOW), true);
  assert.equal(isAdminRecent(daysAgo(8), NOW), false);
});
