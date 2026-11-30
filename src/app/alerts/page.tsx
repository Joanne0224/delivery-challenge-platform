import { redirect } from "next/navigation";
import { requireMember } from "@/lib/session";
import { can, isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { db } from "@/lib/supabase";
import { getGroups, groupLabel } from "@/lib/data";
import { getActiveSettings } from "@/lib/test-mode";
import { ALERT_LABEL, normalizeLimits, type AlertCode } from "@/lib/anomaly";
import { formatDate, formatDateTime } from "@/lib/uber-time";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { setAlertStatusAction } from "./actions";
import { LimitsForm } from "./limits-form";

type Row = {
  id: number;
  work_date: string;
  slot: string;
  code: AlertCode;
  value: string;
  status: string;
  handled_by_name: string | null;
  handled_at: string | null;
  member: { name: string; group_no: number | null } | { name: string; group_no: number | null }[] | null;
};

const TONE: Record<string, string> = { 待處理: "bg-gold", 已確認沒問題: "bg-mint", 已聯絡: "bg-mist" };

// ⚠️ 異常清單（2026/11/23）：學員按了【我確定】的誇張數字。只有管理員和大隊長看得到
// 示範帳號的資料只有示範帳號看得到，不混進正式清單
export default async function AlertsPage() {
  const me = await requireMember();
  if (!can(me, "view_all_details")) redirect("/me");
  const [{ data, error }, groups, settings] = await Promise.all([
    db()
      .from("data_alerts")
      .select("id, work_date, slot, code, value, status, handled_by_name, handled_at, member:members!inner(name, group_no)")
      .eq("is_test", me.is_test)
      .order("work_date", { ascending: false })
      .order("id", { ascending: false })
      .limit(200),
    getGroups(),
    getActiveSettings(),
  ]);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Row[];
  const open = rows.filter((r) => r.status === "待處理");
  const done = rows.filter((r) => r.status !== "待處理");
  const mine = groupLabel(groups, me.group_no);

  const item = (r: Row) => {
    const m = Array.isArray(r.member) ? r.member[0] : r.member;
    return (
      <li key={r.id} className="rounded-3xl bg-bg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-black">
            {m?.name}
            <span className="ml-2 text-sm font-bold text-ink/65">{groupLabel(groups, m?.group_no ?? null).group}</span>
          </p>
          <span className={`rounded-full px-2.5 py-1 text-sm font-extrabold ${TONE[r.status]}`}>{r.status}</span>
        </div>
        <p className="mt-1 font-bold">
          {formatDate(r.work_date)}
          {r.slot ? ` ${r.slot}` : ""}・{ALERT_LABEL[r.code]}：<b className="text-fire-dark">{r.value}</b>
        </p>
        {r.handled_at && (
          <p className="mt-0.5 text-sm font-bold text-ink/65">
            {r.handled_by_name} 於 {formatDateTime(new Date(r.handled_at))} 處理
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {(r.status === "待處理" ? ["已確認沒問題", "已聯絡"] : ["待處理"]).map((s) => (
            <form key={s} action={setAlertStatusAction}>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="status" value={s} />
              <button className="min-h-11 rounded-full bg-white px-4 text-sm font-extrabold transition active:scale-95">{s === "待處理" ? "改回待處理" : s}</button>
            </form>
          ))}
        </div>
      </li>
    );
  };

  return (
    <>
      <AppHeader name={me.name} group={mine.group} leader={mine.leader} active="alerts" team={teamNavLabel(me)} showReport={isStudent(me)} showAdmin={isAdmin(me)} />
      <Page>
        <h1 className="text-2xl font-black">⚠️ 異常清單</h1>
        <p className="text-sm font-bold text-ink/70">學員看過確認卡、按了【我確定】的數字。數字照樣算，這裡只是讓你確認。</p>

        <Card>
          <h2 className="mb-3 text-lg font-extrabold">待處理（{open.length}）</h2>
          {open.length ? <ul className="space-y-3">{open.map(item)}</ul> : <p className="rounded-2xl bg-bg px-4 py-3 font-bold text-ink/65">目前沒有要處理的數字 🎉</p>}
        </Card>

        {done.length > 0 && (
          <Card>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-lg font-extrabold">已處理（{done.length}）</summary>
              <ul className="mt-3 space-y-3">{done.map(item)}</ul>
            </details>
          </Card>
        )}

        {can(me, "edit_settings") && (
          <Card>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-lg font-extrabold">調整門檻</summary>
              <div className="mt-3">
                <LimitsForm limits={normalizeLimits(settings.alert_limits)} />
              </div>
            </details>
          </Card>
        )}
      </Page>
    </>
  );
}
