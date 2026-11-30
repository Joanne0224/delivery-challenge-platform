import { describe, it, test } from "node:test";
import assert from "node:assert/strict";
import { myStanding, rankGroups, rankStandings, type StandingRow } from "./standings";
import { displayName, nameKey, normalizePhone } from "./normalize";

test("同分時先完成回報的排前面，名次不並列", () => {
  const ranked = rankStandings([
    { member_id: "a", name: "甲", group_no: 1, total: 30, last_report_at: "2026-11-25T10:00:00Z" },
    { member_id: "b", name: "乙", group_no: 1, total: 30, last_report_at: "2026-11-25T09:00:00Z" },
    { member_id: "c", name: "丙", group_no: 2, total: 40, last_report_at: "2026-11-26T09:00:00Z" },
    { member_id: "d", name: "丁", group_no: 2, total: 0, last_report_at: null },
  ]);
  assert.deepEqual(ranked.map((r) => [r.member_id, r.rank]), [["c", 1], ["b", 2], ["a", 3], ["d", null]]);
});

test("各組排名用總趟數", () => {
  const g = rankGroups(
    [
      { member_id: "a", name: "甲", group_no: 1, total: 30, last_report_at: null },
      { member_id: "b", name: "乙", group_no: 2, total: 20, last_report_at: null },
      { member_id: "c", name: "丙", group_no: 2, total: 20, last_report_at: null },
      { member_id: "d", name: "丁", group_no: null, total: 99, last_report_at: null },
    ],
    [1, 2],
  );
  assert.deepEqual(g.map((x) => [x.group_no, x.total, x.average, x.rank]), [[2, 40, 20, 1], [1, 30, 30, 2]]);
});

test("姓名與手機比對", () => {
  assert.equal(nameKey("林大同 David LIN"), nameKey("林大同"));
  assert.equal(nameKey(" 黄 小 明 "), nameKey("黃小明"));
  assert.equal(nameKey("Amy"), nameKey("amy "));
  assert.equal(displayName("林大同 David LIN"), "林大同");
  assert.equal(normalizePhone("912345678"), "0912345678");
  assert.equal(normalizePhone("+886 912-345-678"), "0912345678");
});

describe("myStanding", () => {
  const mk = (id: string, total: number, t: string): StandingRow => ({ member_id: id, name: id, group_no: 1, total, last_report_at: total ? t : null });
  const rows = rankStandings([
    mk("a", 50, "2026-11-25T01:00:00Z"),
    mk("b", 40, "2026-11-25T01:00:00Z"),
    mk("c", 40, "2026-11-25T02:00:00Z"),
    mk("d", 10, "2026-11-25T01:00:00Z"),
    mk("z", 0, ""),
  ]);
  it("第 1 名：領先第 2 名幾趟", () => {
    const s = myStanding(rows, "a", 2);
    assert.equal(s.kind === "in" && s.leadOverNext, 10);
    assert.equal(s.kind === "in" && s.qualified, true);
  });
  it("同分排後面：要多 1 趟才超過", () => {
    const s = myStanding(rows, "c", 2);
    assert.equal(s.kind === "in" && s.rank, 3);
    assert.equal(s.kind === "in" && s.toPassAhead, 1);
    assert.equal(s.kind === "in" && s.toQualify, 1);
  });
  it("還沒有趟數", () => {
    const s = myStanding(rows, "z", 2);
    assert.equal(s.kind === "in" && s.rank, null);
    assert.equal(s.kind === "in" && s.toQualify, 41);
  });
  it("有趟數的人不到入圍人數：1 趟就入圍", () => {
    const s = myStanding(rows, "z", 15);
    assert.equal(s.kind === "in" && s.toQualify, 1);
  });
  it("沒參加排名", () => assert.equal(myStanding(rows, "x", 15).kind, "absent"));
});
