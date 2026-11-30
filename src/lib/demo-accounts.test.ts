import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutTestMembers } from "./demo-accounts";

test("備份不含測試帳號和他們的資料，真實學員和管理紀錄都留著", () => {
  const out = withoutTestMembers({
    settings: [{ id: true }],
    groups: [{ no: 1 }],
    members: [{ id: "real", is_test: false }, { id: "demo", is_test: true }],
    onboarding: [{ member_id: "real" }, { member_id: "demo" }],
    reports: [{ id: 1, member_id: "real" }, { id: 2, member_id: "demo" }],
    report_history: [{ id: 1, member_id: "real" }, { id: 2, member_id: "demo" }],
    work_hours: [{ member_id: "real" }, { member_id: "demo" }],
    announcement_reads: [{ member_id: "real" }, { member_id: "demo" }],
    admin_log: [{ id: 1, target_id: "demo" }],
  });
  assert.deepEqual(out.members, [{ id: "real", is_test: false }]);
  for (const t of ["onboarding", "reports", "report_history", "work_hours", "announcement_reads"]) {
    assert.equal(out[t].length, 1, t);
    assert.equal((out[t][0] as { member_id: string }).member_id, "real");
  }
  assert.equal(out.settings.length, 1);
  assert.equal(out.groups.length, 1);
  assert.equal(out.admin_log.length, 1);
});
