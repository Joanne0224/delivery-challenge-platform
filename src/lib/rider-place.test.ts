import { test } from "node:test";
import assert from "node:assert/strict";
import { canRide, rideDistance, rideDuration, RIDE_SPEED, type Box } from "./rider-place";

const me: Box = { left: 322, right: 374, top: 714, bottom: 766 };

test("沒有東西擋：騎到畫面左邊", () => {
  assert.equal(rideDistance([], me), 322 - 16);
});

test("同一條帶上有輸入框：停在它右邊", () => {
  const input = { left: 16, right: 150, top: 700, bottom: 760 };
  assert.equal(rideDistance([input], me), 322 - 158);
});

test("不在同一條帶上的不算", () => {
  assert.equal(rideDistance([{ left: 16, right: 300, top: 100, bottom: 160 }], me), 306);
});

test("距離太短就不騎", () => {
  assert.equal(rideDistance([{ left: 16, right: 250, top: 714, bottom: 766 }], me), 0);
});

test("速度慢一半：300px 單程約 15.8 秒", () => {
  assert.equal(RIDE_SPEED, 19);
  assert.ok(Math.abs(rideDuration(300) - (300 / 19) * 2000 - 1200) < 2);
});

test("打字、捲動、視窗打開、在背景、減少動態效果時不騎", () => {
  const ok = { reduced: false, pageHidden: false, typing: false, scrolling: false, modal: false };
  assert.equal(canRide(ok), true);
  for (const k of Object.keys(ok)) assert.equal(canRide({ ...ok, [k]: true }), false);
});
