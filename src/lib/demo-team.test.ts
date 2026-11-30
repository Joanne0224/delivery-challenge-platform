import { test } from "node:test";
import assert from "node:assert/strict";
import { audienceStats, audienceTag, inAudience, type Audience } from "./audience";
import { DEMO_GROUP_NO, DEMO_LEADER_ID, isDemoLeader } from "./demo-accounts";
import { demoTeam } from "./demo-team";

const none: Audience = { all: false, members: [], groups: [], roles: [], novice: false, finalists: false };
const leader = { id: DEMO_LEADER_ID, group_no: null, roles: ["外送關懷長"], novice: false, finalist: false };

test("假組員只綁帳號 ID：同名但 ID 不同、或不是測試帳號都不算", () => {
  assert.equal(isDemoLeader({ id: DEMO_LEADER_ID, is_test: true }), true);
  assert.equal(isDemoLeader({ id: "00000000-0000-4000-8000-000000000000", is_test: true }), false);
  assert.equal(isDemoLeader({ id: DEMO_LEADER_ID, is_test: false }), false);
});

test("假組員都姓示範、在獨立的示範組", () => {
  const t = demoTeam("2026-11-24");
  assert.equal(t.length, 5);
  assert.ok(t.every((m) => m.name.startsWith("示範") && m.group_no === DEMO_GROUP_NO));
  assert.ok(DEMO_GROUP_NO < 1);
});

test("展示關懷長不收指定給關懷長的公告，真的關懷長照收", () => {
  const a = { ...none, roles: ["外送關懷長" as const] };
  assert.equal(inAudience(a, leader), false);
  assert.equal(audienceTag(a, leader, String), null);
  assert.equal(inAudience(a, { ...leader, id: "real-leader" }), true);
});

test("展示關懷長不算進公告對象人數", () => {
  const people = [
    { id: DEMO_LEADER_ID, name: "展示關懷長", group_no: null, roles: ["外送關懷長"], left_at: null, is_test: true },
    { id: "real", name: "甲", group_no: 1, roles: ["學員", "外送關懷長"], left_at: null, is_test: false },
  ];
  const s = audienceStats({ ...none, roles: ["外送關懷長"] }, people, { novice: new Set(), finalist: new Set() }, new Set());
  assert.equal(s.total, 1);
  assert.deepEqual(s.unread, ["甲"]);
});
