import { test } from "node:test";
import assert from "node:assert/strict";
import { matchLogin, type LoginCandidate } from "./login-match";

const m = (id: string, name_key: string, phone: string | null, extra: Partial<LoginCandidate> = {}): LoginCandidate => ({
  id, name_key, aliases: [], phone, phone_alt: null, left_at: null, ...extra,
});
const list = [
  m("a", "王小明", "0911111111"),
  m("b", "林大同", null),
  m("c", "張美華", "0922222222", { aliases: ["amy"] }),
  m("d", "吳佳玲", "0933333333", { phone_alt: "0944444444" }),
  m("e", "周志明", "0955555555", { left_at: "2026-11-19T00:00:00Z" }),
];

test("手機＋姓名都對", () => {
  assert.equal(matchLogin(list, "0911111111", "王小明").kind, "phone");
});
test("用暱稱登入", () => {
  assert.equal(matchLogin(list, "0922222222", "Amy").kind, "phone");
});
test("用第二支手機登入", () => {
  const r = matchLogin(list, "0944444444", "吳佳玲");
  assert.equal(r.kind, "phone");
  assert.equal(r.kind === "phone" && r.viaAlt, true);
});
test("手機對但姓名不對：請他在群組 @管理員", () => {
  const r = matchLogin(list, "0911111111", "李大華");
  assert.equal(r.kind === "error" && r.message.includes("請在群組留言並 @管理員"), true);
});
test("管理頁改名後，舊暱稱仍能登入", () => {
  const renamed = [m("w", "陳大文", "0988888888", { aliases: ["dawen"] })];
  assert.equal(matchLogin(renamed, "0988888888", "Dawen").kind, "phone");
});
test("沒留電話的人首次補填（英文名也能對到）", () => {
  const r = matchLogin(list, "0966666666", "林大同 David LIN");
  assert.equal(r.kind, "fill");
});
test("姓名已綁另一支手機", () => {
  const r = matchLogin(list, "0977777777", "王小明");
  assert.equal(r.kind === "error" && r.message.includes("已經綁定"), true);
});
test("都找不到", () => {
  const r = matchLogin(list, "0977777777", "路人甲");
  assert.equal(r.kind === "error" && r.message.includes("找不到"), true);
});
test("退出的人不能登入", () => {
  assert.equal(matchLogin(list, "0955555555", "周志明").kind, "error");
});
