import Link from "next/link";
import { db } from "@/lib/supabase";
import { formatDateTime, taipeiToday } from "@/lib/uber-time";
import { Card } from "@/components/ui";
import { supabaseUrl } from "@/lib/supabase-url";

// 🩺 系統狀態（2026/11/25，只有管理員，放在管理頁最上面）
// 打開管理頁時讀幾個小數字（都是 count，只回筆數不回資料）；Vercel、Supabase 的免費額度用量網站讀不到，放後台連結
export async function StatusCard({ testMode, selfRegister, pendingConfirm, notLoggedIn, students }: { testMode: boolean; selfRegister: boolean; pendingConfirm: number; notLoggedIn: number; students: number }) {
  const today = taipeiToday(new Date());
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const last = async (actions: string[]) => {
    const { data } = await db().from("admin_log").select("created_at").in("action", actions).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return data ? formatDateTime(new Date(data.created_at as string)) : "還沒有紀錄";
  };
  const [reports, hours, alerts, cron, autoBackup, manualBackup] = await Promise.all([
    count(db().from("reports").select("id", { count: "exact", head: true }).eq("report_date", today).eq("is_test", false)),
    count(db().from("work_hours").select("member_id", { count: "exact", head: true }).eq("work_date", today).eq("is_test", false)),
    count(db().from("data_alerts").select("id", { count: "exact", head: true }).eq("status", "待處理").eq("is_test", false)),
    last(["每日保險"]),
    last(["備份"]),
    last(["下載備份"]),
  ]);
  const ref = new URL(supabaseUrl()).hostname.split(".")[0];
  const row = (label: string, value: string, warn = false) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink/8 py-2 last:border-0">
      <dt className="font-bold text-ink/70">{label}</dt>
      <dd className={`text-right font-extrabold ${warn ? "text-fire-dark" : ""}`}>{value}</dd>
    </div>
  );
  return (
    <Card>
      <h2 className="mb-2 text-lg font-extrabold">🩺 系統狀態</h2>
      <dl className="text-sm">
        {row("每日保險最後一次", cron)}
        {row("今天回報", `${reports} 筆`)}
        {row("今天填工作卡", `${hours} 人`)}
        {row("還沒登入", `${notLoggedIn}／${students} 人`, notLoggedIn > 0)}
        {row("異常清單待處理", `${alerts} 筆`, alerts > 0)}
        {row("待確認清單", `${pendingConfirm} 人`, pendingConfirm > 0)}
        {row("測試模式", testMode ? "🧪 開著" : "關", testMode)}
        {row("開放註冊", selfRegister ? "開著" : "關")}
        {row("每週自動備份最後一次", autoBackup, autoBackup === "還沒有紀錄")}
        {row("手動下載備份最後一次", manualBackup)}
      </dl>
      <div className="mt-3 flex flex-wrap gap-2 text-sm font-extrabold">
        {alerts > 0 && (
          <Link prefetch={false} href="/alerts" className="flex min-h-11 items-center rounded-full bg-gold px-4">
            看異常清單 ›
          </Link>
        )}
        <a href="https://vercel.com/dashboard/usage" target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-full bg-bg px-4">
          Vercel 用量 ↗
        </a>
        <a href={`https://supabase.com/dashboard/project/${ref}/usage`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-full bg-bg px-4">
          Supabase 用量 ↗
        </a>
      </div>
      <p className="mt-2 text-xs font-bold text-ink/50">用量要登入 Vercel、Supabase 後台看：Vercel 看 Active CPU（每 30 天 4 小時），Supabase 看 Egress（每月 5 GB）。</p>
    </Card>
  );
}
