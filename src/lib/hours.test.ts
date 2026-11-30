import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMinutes, hoursLabel, parseHM } from "./hours";

test("工時顯示", () => {
  assert.equal(formatMinutes(450), "7 小時 30 分");
  assert.equal(formatMinutes(480), "8 小時");
  assert.equal(formatMinutes(45), "45 分");
  assert.equal(formatMinutes(0), "0 小時");
  assert.equal(hoursLabel(1920), "32");
  assert.equal(hoursLabel(1950), "32.5");
});

test("時、分兩格換成分鐘", () => {
  assert.equal(parseHM("7", "30"), 450);
  assert.equal(parseHM("", "45"), 45);
  assert.equal(parseHM("", ""), 0);
  assert.equal(parseHM("3", "60"), null);
  assert.equal(parseHM("25", "0"), null);
  assert.equal(parseHM("-1", "0"), null);
  assert.equal(parseHM("1.5", "0"), null);
  assert.equal(parseHM("24", "1"), null);
});
