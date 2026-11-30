import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDigits } from "./digits";

test("去掉開頭的 0", () => {
  assert.equal(cleanDigits("0888", 7), "888");
  assert.equal(cleanDigits("000", 7), "0");
  assert.equal(cleanDigits("0", 7), "0");
  assert.equal(cleanDigits("", 7), "");
});

test("只留數字、全形轉半形、限制長度", () => {
  assert.equal(cleanDigits("１,２00元", 7), "1200");
  assert.equal(cleanDigits("12345678", 7), "1234567");
  assert.equal(cleanDigits("07", 2), "7");
});
