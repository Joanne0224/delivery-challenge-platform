import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAway } from "./scroll-away";

test("往下捲 12px 才淡出、往上 6px 才回來、最上面不淡出", () => {
  assert.equal(nextAway(false, 11, 300), false);
  assert.equal(nextAway(false, 12, 300), true);
  assert.equal(nextAway(true, -5, 300), true);
  assert.equal(nextAway(true, -6, 300), false);
  assert.equal(nextAway(true, 30, 20), false);
});
