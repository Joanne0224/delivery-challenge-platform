import "server-only";
import type { SubsidyRow } from "./subsidy";
import { db } from "./supabase";
import type { DayHours } from "./hours";
import { sessionCap, type PunchSession } from "./punch";
import { checkReportDate, type TimeRules } from "./uber-time";

// 今天工作時數（work_hours 資料表，2026/11/21）：一人一天一筆，存分鐘
export type WorkHoursRow = { member_id: string; work_date: string; uber_minutes: number; job_minutes: number; income: number | null };

// 一段日期內的工時；不給 memberIds 就是全部人（關懷長頁、備份用）
export async function getWorkHours(from: string, to: string, memberIds?: string[]): Promise<WorkHoursRow[]> {
  if (memberIds && !memberIds.length) return [];
  let q = db().from("work_hours").select("member_id, work_date, uber_minutes, job_minutes, income").gte("work_date", from).lte("work_date", to);
  if (memberIds) q = q.in("member_id", memberIds);
  const { data, error } = await q.limit(5000);
  if (error) {
    // 資料表還沒建好時網站照常能用
    console.error("讀工時失敗", error.message);
    return [];
  }
  return data as WorkHoursRow[];
}

// 一個人的工時：日期 → { uber, job, income }
export function hoursByDate(rows: WorkHoursRow[]): Record<string, DayHours> {
  return Object.fromEntries(rows.map((r) => [r.work_date, { uber: r.uber_minutes, job: r.job_minutes, income: r.income }]));
}

// ── 打卡紀錄（work_sessions，2026/11/27）──

export async function getSessions(from: string, to: string, memberId: string): Promise<PunchSession[]> {
  const { data, error } = await db()
    .from("work_sessions")
    .select("id, work_date, started_at, ended_at, auto_closed")
    .eq("member_id", memberId)
    .or(`and(work_date.gte.${from},work_date.lte.${to}),ended_at.is.null`)
    .order("started_at")
    .limit(500);
  if (error) {
    console.error("讀打卡紀錄失敗", error.message);
    return [];
  }
  return data as PunchSession[];
}

// 正在計時的人（組員頁「🛵 外送中」）
export async function getOpenSessions(memberIds: string[]): Promise<{ member_id: string; started_at: string }[]> {
  if (!memberIds.length) return [];
  const { data, error } = await db().from("work_sessions").select("member_id, started_at").is("ended_at", null).in("member_id", memberIds);
  if (error) {
    console.error("讀計時中失敗", error.message);
    return [];
  }
  return data;
}

// 忘了收工的自動停在隔天 04:00；回傳停了幾段。只有真的過了時間才會寫資料庫
// 2026/11/28：那天所在的週已經鎖住（週一中午 12:00 後）→ 只停下來、標 ⚠️，不加進外送時間（鎖住的週不能再改）
export async function closeStaleSessions(memberId: string | null, rules: TimeRules, now = new Date()): Promise<number> {
  let q = db().from("work_sessions").select("id, member_id, work_date").is("ended_at", null);
  if (memberId) q = q.eq("member_id", memberId);
  const { data, error } = await q.limit(1000);
  if (error) {
    console.error("自動收工失敗", error.message);
    return 0;
  }
  let n = 0;
  for (const s of data ?? []) {
    const cap = sessionCap(s.work_date);
    if (now.getTime() < cap) continue;
    const r = checkReportDate(s.work_date, now, rules).ok
      ? await db().rpc("stop_work_session", { p_member: s.member_id, p_at: now.toISOString() })
      : await db().from("work_sessions").update({ ended_at: new Date(cap).toISOString(), auto_closed: true, updated_at: now.toISOString() }).eq("id", s.id).is("ended_at", null);
    if (r.error) console.error("自動收工失敗", r.error.message);
    else n++;
  }
  return n;
}

// ── 補貼／其他收入（extra_income，2026/11/27）──
// 2026/11/28 補貼算進「補的那兩週」（cover_from，lib/subsidy.ts）：入帳日不一定在要看的週裡，所以一次讀這些人全部的補貼（一人一個月約 2 筆）
export type ExtraRow = SubsidyRow & { member_id: string };

export async function getExtraIncome(memberIds: string[]): Promise<ExtraRow[]> {
  if (!memberIds.length) return [];
  const { data, error } = await db().from("extra_income").select("id, member_id, income_date, amount, note, cover_from").in("member_id", memberIds).order("income_date").order("id").limit(5000);
  if (error) {
    console.error("讀補貼失敗", error.message);
    return [];
  }
  return data as ExtraRow[];
}
