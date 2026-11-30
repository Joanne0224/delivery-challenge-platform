import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getActiveSettings } from "@/lib/test-mode";
import { SETTINGS_TAG } from "@/lib/settings";
import { TEAM_TAG } from "@/lib/data";
import { syncFinalists } from "@/lib/announcements";
import { db } from "@/lib/supabase";
import { closeStaleSessions } from "@/lib/work-hours";

// 每天固定時間的保險（2026/11/21）：Vercel 免費版定時工作每天呼叫一次（vercel.json crons，UTC 16:05＝台北 00:05，
// 免費版可能在那一小時內任何時間才跑）。
// 目前做的事：測試模式時間到了（11/24 00:00）就真的結束並清掉測試回報，不用等第一個人開網站。
// 重複呼叫沒有副作用（end_test_mode 只會執行一次）。有設 CRON_SECRET 時只接受 Vercel 帶的密碼。
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("unauthorized", { status: 401 });
  try {
    const before = Date.now();
    const s = await getActiveSettings();
    revalidateTag(SETTINGS_TAG);
    // 預約發布的入圍者公告：補記當時的前 15 名（失敗不影響其他保險）
    const finalistsAdded = await syncFinalists().catch(() => 0);
    // 忘了收工、過了隔天 04:00 的打卡自動停在 04:00（學員打開首頁時也會做；這裡補沒打開的人，2026/11/27）
    const sessionsClosed = await closeStaleSessions(null, s);
    if (sessionsClosed) revalidateTag(TEAM_TAG);
    // 送出編號只是防重複，留 14 天就夠
    await db().from("submit_receipts").delete().lt("created_at", new Date(Date.now() - 14 * 86400_000).toISOString());
    const result = { ok: true, test_mode: s.test_mode, finalists_added: finalistsAdded, sessions_closed: sessionsClosed, ms: Date.now() - before };
    // 管理頁「系統狀態」看最後一次跑的時間（一天一筆，2026/11/25）；記不進去也不影響保險本身
    await db().from("admin_log").insert({ actor_id: null, actor_name: "系統（每日保險）", action: "每日保險", reason: null, detail: result }).then(undefined, () => undefined);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
