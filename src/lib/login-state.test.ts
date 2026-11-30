import { test } from "node:test";
import assert from "node:assert/strict";
import { countLogin, isFirstWeek, loginState } from "./login-state";

test("三種狀態", () => {
  assert.equal(loginState(null, false), "none");
  assert.equal(loginState("2026-11-23T01:00:00Z", false), "no_setup");
  assert.equal(loginState("2026-11-23T01:00:00Z", true), "ready");
  assert.equal(loginState(null, true), "ready"); // 做過設定一定登入過
});

test("人數統計", () => {
  assert.deepEqual(countLogin([{ login: "none" }, { login: "none" }, { login: "no_setup" }, { login: "ready" }]), { none: 2, no_setup: 1, ready: 1 });
});

test("第一週到開跑那週的週日", () => {
  assert.equal(isFirstWeek("2026-11-23", "2026-11-24"), true);
  assert.equal(isFirstWeek("2026-11-29", "2026-11-24"), true);
  assert.equal(isFirstWeek("2026-11-30", "2026-11-24"), false);
});
