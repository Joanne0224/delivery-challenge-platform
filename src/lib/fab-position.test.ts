import { test } from "node:test";
import assert from "node:assert/strict";
import { covers, type Box } from "./fab-position";

const fab: Box = { left: 322, right: 374, top: 776, bottom: 828 };

test("沒有東西擋住：不用藏", () => {
  assert.equal(covers(fab, []), false);
  assert.equal(covers(fab, [{ left: 16, right: 374, top: 100, bottom: 200 }]), false);
});

test("左邊的東西不算蓋到", () => {
  assert.equal(covers(fab, [{ left: 16, right: 300, top: 770, bottom: 830 }]), false);
});

test("回報按鈕、輸入框在下面：要藏", () => {
  assert.equal(covers(fab, [{ left: 16, right: 374, top: 760, bottom: 830 }]), true);
  // 貼得很近（差 3px）也算
  assert.equal(covers(fab, [{ left: 16, right: 374, top: 831, bottom: 880 }]), true);
});
