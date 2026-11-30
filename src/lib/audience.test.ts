import { test } from "node:test";
import assert from "node:assert/strict";
import { audienceLabel, audienceStats, audienceTag, EVERYONE, finalistIds, hasTarget, inAudience, normalizeAudience, type Audience, type Person, type Viewer } from "./audience";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const none: Audience = { all: false, members: [], groups: [], roles: [], novice: false, finalists: false };
const viewer = (x: Partial<Viewer> = {}): Viewer => ({ id: A, group_no: 4, roles: ["學員"], novice: false, finalist: false, ...x });
const groupName = (n: number) => `第${"一二三四五六七八"[n - 1]}組`;

test("舊公告是所有人；看不懂的內容不會變成所有人", () => {
  assert.deepEqual(normalizeAudience({ all: true }), EVERYONE);
  assert.equal(normalizeAudience(null).all, false);
  assert.equal(normalizeAudience({ foo: 1 }).all, false);
  assert.equal(hasTarget(normalizeAudience({ foo: 1 })), false);
});

test("整理表單內容：去掉不合法的值", () => {
  const a = normalizeAudience({ members: [A, A, "x"], groups: [4, 4, 9, 0, 1], roles: ["大隊長", "管理員"], novice: true, finalists: "yes" });
  assert.deepEqual(a, { all: false, members: [A], groups: [1, 4], roles: ["大隊長"], novice: true, finalists: false });
});

test("只有對象看得到，條件取聯集", () => {
  assert.equal(inAudience(EVERYONE, viewer()), true);
  assert.equal(inAudience(none, viewer()), false);
  assert.equal(inAudience({ ...none, members: [A] }, viewer()), true);
  assert.equal(inAudience({ ...none, members: [B] }, viewer()), false);
  assert.equal(inAudience({ ...none, groups: [4] }, viewer()), true);
  assert.equal(inAudience({ ...none, groups: [3] }, viewer()), false);
  assert.equal(inAudience({ ...none, groups: [4] }, viewer({ group_no: null })), false);
  assert.equal(inAudience({ ...none, roles: ["外送關懷長"] }, viewer({ roles: ["學員", "外送關懷長"] })), true);
  assert.equal(inAudience({ ...none, novice: true }, viewer({ novice: true })), true);
  assert.equal(inAudience({ ...none, novice: true }, viewer()), false);
  assert.equal(inAudience({ ...none, finalists: true }, viewer({ finalist: true })), true);
  assert.equal(inAudience({ ...none, groups: [1], finalists: true }, viewer({ finalist: true })), true);
});

test("卡片小標籤", () => {
  assert.equal(audienceTag(EVERYONE, viewer(), groupName), null);
  assert.equal(audienceTag({ ...none, members: [A], finalists: true }, viewer({ finalist: true }), groupName), "給你");
  assert.equal(audienceTag({ ...none, finalists: true }, viewer({ finalist: true }), groupName), "給入圍者");
  assert.equal(audienceTag({ ...none, novice: true }, viewer({ novice: true }), groupName), "給新手");
  assert.equal(audienceTag({ ...none, roles: ["大隊長"] }, viewer({ roles: ["大隊長"] }), groupName), "給大隊長");
  assert.equal(audienceTag({ ...none, groups: [4] }, viewer(), groupName), "給第四組");
});

test("管理頁的對象文字", () => {
  assert.equal(audienceLabel(EVERYONE, groupName), "所有人");
  assert.equal(audienceLabel({ ...none, members: [A], groups: [1, 4], roles: ["大隊長"], novice: true, finalists: true }, groupName), "1 位學員、第一組、第四組、大隊長、新手、入圍者");
});

test("入圍者＝前 N 名，沒趟數不算", () => {
  const rows = [{ member_id: "a", rank: 1 }, { member_id: "b", rank: 2 }, { member_id: "c", rank: 3 }, { member_id: "d", rank: null }];
  assert.deepEqual(finalistIds(rows, 2), ["a", "b"]);
  assert.deepEqual(finalistIds(rows, 15), ["a", "b", "c"]);
});

test("已讀 N／對象 M：退出的不算，示範帳號只有被指定才算", () => {
  const p = (id: string, x: Partial<Person> = {}): Person => ({ id, name: id, group_no: 4, roles: ["學員"], left_at: null, is_test: false, ...x });
  const people = [p("real"), p("real2", { group_no: 1 }), p("left", { left_at: "2026-11-23" }), p(A, { is_test: true, name: "示範" }), p("admin", { roles: ["管理員"], group_no: null })];
  const flags = { novice: new Set<string>(), finalist: new Set(["real"]) };
  assert.deepEqual(audienceStats(EVERYONE, people, flags, new Set(["real"])), { read: 1, total: 2, unread: ["real2"] });
  assert.deepEqual(audienceStats({ ...none, groups: [4] }, people, flags, new Set()), { read: 0, total: 1, unread: ["real"] });
  assert.deepEqual(audienceStats({ ...none, members: [A] }, people, flags, new Set([A])), { read: 1, total: 1, unread: [] });
  assert.deepEqual(audienceStats({ ...none, finalists: true }, people, flags, new Set()), { read: 0, total: 1, unread: ["real"] });
});
