import { NextResponse } from "next/server";
import { getStandings } from "@/lib/data";

// 排行榜版本號（2026/11/21 省用量）：開著排行榜的頁面每 60 秒（或收到 Realtime 訊號時）只問這個，
// 回應只有十幾個字；版本號有變才重新抓整份排行榜。讀的是共用暫存，不會每次都查資料庫。
// 只有名次與趟數的指紋，沒有任何個人資料，所以不用登入。
export const dynamic = "force-dynamic";

export async function GET() {
  const { version } = await getStandings();
  return NextResponse.json({ v: version }, { headers: { "cache-control": "no-store" } });
}
