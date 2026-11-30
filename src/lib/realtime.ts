import "server-only";
import { supabaseUrl } from "./supabase-url";

// 排行榜即時更新（2026/11/21）：有人送出或修改回報後，用 Supabase Realtime 的 broadcast 送一個「排行榜已更新」的小訊號。
// 開著排行榜的人收到後，先問版本號（/api/leaderboard/version），有變才重新抓排行榜。
// 訊號沒有任何資料（payload 空的），所以頻道公開也沒關係；送失敗就算了，前端還有每 60 秒檢查一次的備援。
export const LEADERBOARD_TOPIC = "leaderboard";
export const LEADERBOARD_EVENT = "updated";

export async function broadcastLeaderboardUpdated() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return;
  try {
    await fetch(`${supabaseUrl()}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: LEADERBOARD_TOPIC, event: LEADERBOARD_EVENT, payload: {} }] }),
      signal: AbortSignal.timeout(1500), // 不要因為 Realtime 慢而拖慢送出回報
    });
  } catch (e) {
    console.error("排行榜廣播失敗（前端會退回每 60 秒檢查）", e);
  }
}
