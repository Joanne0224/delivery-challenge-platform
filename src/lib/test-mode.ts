import "server-only";
import { cache } from "react";
import { db } from "./supabase";
import { getSettings, type Settings } from "./settings";

// 測試模式（2026/11/20 使用者要求）
// - 管理頁按「測試開始」：之後所有新的回報都標為測試，不分日期都算進外送王累計和排行榜，全站頂端顯示「🧪 測試中」
// - 按「測試結束，清除資料，開始使用」（要輸入「開始使用」）：只刪測試回報，回到正式模式
// - 忘了按結束：test_auto_end_at（11/24 00:00）一到就當作已結束；之後第一次有人開頁或回報時，
//   在資料庫裡真的執行結束並清掉測試回報（end_test_mode 只會執行一次）

export const AUTO_END_ACTOR = "系統（時間到自動結束測試）";

export function testModeOn(s: Settings, now = new Date()): boolean {
  return s.test_mode && now < new Date(s.test_auto_end_at);
}

// 全站讀設定都用這個：test_mode 已經算好「時間到了沒」
// 暫存的設定說「測試中」時，再直接問一次資料庫（只在測試期間多一次很小的查詢）：
// 按「測試結束」後暫存要幾秒才更新，不然頂端「🧪 測試中」會多掛幾秒（2026/11/21 實測）
export const getActiveSettings = cache(async (): Promise<Settings> => {
  let s = await getSettings();
  if (s.test_mode) {
    const { data } = await db().from("settings").select("test_mode, test_started_at").single();
    if (data && !data.test_mode) s = { ...s, test_mode: false, test_started_at: null };
  }
  const now = new Date();
  if (s.test_mode && !testModeOn(s, now)) {
    await autoEndTestMode();
    return { ...s, test_mode: false, test_started_at: null };
  }
  return s;
});

async function autoEndTestMode() {
  const { data, error } = await db().rpc("end_test_mode");
  if (error) {
    console.error("自動結束測試失敗", error);
    return;
  }
  if (typeof data === "number" && data >= 0) {
    await db().from("admin_log").insert({ actor_id: null, actor_name: AUTO_END_ACTOR, action: "測試結束（自動）", reason: null, detail: { deleted_reports: data } });
  }
}

// 外送王累計的日期範圍：測試中不分日期
export function rankingRange(s: Settings): { start: string; end: string } {
  return testModeOn(s) ? { start: "2000-01-01", end: "2100-12-31" } : { start: s.comp_start, end: s.comp_end };
}
