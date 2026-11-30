import { test } from "node:test";
import assert from "node:assert/strict";
import { featuresFor, featuresForAll } from "./features";

test("開關沒設定（資料表還沒加欄位）＝關；示範帳號一直開", () => {
  assert.deepEqual(featuresFor({}, { is_test: false }), { punch: false, extra: false });
  assert.deepEqual(featuresFor({}, { is_test: true }), { punch: true, extra: true });
  assert.deepEqual(featuresFor({ punch_enabled: true, extra_enabled: false }, { is_test: false }), { punch: true, extra: false });
  assert.deepEqual(featuresForAll({ punch_enabled: null, extra_enabled: true }), { punch: false, extra: true });
});
