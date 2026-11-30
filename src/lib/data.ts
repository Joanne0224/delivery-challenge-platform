import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { db } from "./supabase";
import { getActiveSettings, rankingRange } from "./test-mode";
import { rankStandings, type StandingRow } from "./standings";
import { NICK_ONLY_NOTE } from "./texts";
import { normalizeSlot } from "./slots";

export const STANDINGS_TAG = "standings";
export const GROUPS_TAG = "groups";
export const MEMBERS_TAG = "members"; // 名單有變（管理頁、登入補電話、認領暱稱、自行註冊、首次設定）
export const TEAM_TAG = "team"; // 組員頁的統計（工時、首次設定有變）

export type Group = { no: number; name: string; care_leader_id: string | null; care_leader_name: string | null };

// 組別與外送關懷長（暫存 1 分鐘；管理頁改動時立刻清掉。名單匯入腳本清不到網站的暫存，匯入後最多 1 分鐘才看得到）
export const getGroups = unstable_cache(
  async (): Promise<Group[]> => {
    const { data, error } = await db()
      .from("groups")
      .select("no, name, care_leader_id, leader:members!groups_care_leader_fk(name)")
      .order("no");
    if (error) throw error;
    return (data ?? []).map((g) => {
      const leader = Array.isArray(g.leader) ? g.leader[0] : g.leader;
      return { no: g.no, name: g.name, care_leader_id: g.care_leader_id, care_leader_name: leader?.name ?? null };
    });
  },
  ["groups"],
  { revalidate: 60, tags: [GROUPS_TAG] },
);

export function groupLabel(groups: Group[], groupNo: number | null) {
  if (groupNo == null) return { group: "待分組", leader: null as string | null };
  const g = groups.find((x) => x.no === groupNo);
  return { group: g?.name ?? `第${groupNo}組`, leader: g?.care_leader_name ?? null };
}

// 排行榜：暫存 1 分鐘；有人回報時 revalidateTag 立刻更新（坑 #1：打開頁面不要每次重算）
// 測試帳號不上排行榜。
// 現在的排名（不暫存）：送出回報後算「離下一名還差幾趟」用
export async function computeStandingsNow() {
  // 測試中不分日期都算（rankingRange）
  const { start, end } = rankingRange(await getActiveSettings());
  const { data, error } = await db().rpc("standings", { p_start: start, p_end: end });
  if (error) throw error;
  const rows = (data as (StandingRow & { is_test: boolean; total: number | string })[])
    .filter((r) => !r.is_test)
    .map((r) => ({ member_id: r.member_id, name: r.name, group_no: r.group_no, total: Number(r.total), last_report_at: r.last_report_at }));
  return rankStandings(rows);
}

// version：名次與趟數的指紋，排行榜頁每 60 秒只問「版本號有沒有變」，有變才重新抓整份（2026/11/21 省用量）
export const getStandings = unstable_cache(
  async () => {
    const rows = await computeStandingsNow();
    const version = createHash("sha1")
      .update(JSON.stringify(rows.map((r) => [r.member_id, r.total, r.rank])))
      .digest("hex")
      .slice(0, 12);
    return { rows, computedAt: new Date().toISOString(), version };
  },
  ["standings"],
  { revalidate: 60, tags: [STANDINGS_TAG] },
);

// 蓋牌前那一刻的排行榜（2026/11/21）：學員、關懷長在蓋牌週看到的公開排行榜。
// 從回報修改紀錄算回 freeze_at 那一刻（standings_at），之後不會再變，所以暫存 1 小時；key 含蓋牌時間，改了設定就重算。
export const getFrozenStandings = unstable_cache(
  async (start: string, end: string, freezeAt: string) => {
    const { data, error } = await db().rpc("standings_at", { p_start: start, p_end: end, p_at: freezeAt });
    if (error) throw error;
    const rows = (data as (StandingRow & { is_test: boolean; total: number | string })[])
      .filter((r) => !r.is_test)
      .map((r) => ({ member_id: r.member_id, name: r.name, group_no: r.group_no, total: Number(r.total), last_report_at: r.last_report_at }));
    return { rows: rankStandings(rows), computedAt: freezeAt, version: "frozen" };
  },
  ["standings-frozen"],
  // 不掛 STANDINGS_TAG：蓋牌後每次有人回報都會清 STANDINGS_TAG，快照又不會變，不用跟著重算
  { revalidate: 3600, tags: ["standings-frozen"] },
);

export type Report = {
  id: number;
  report_date: string;
  slot: string;
  trips: number;
  income: number | null;
  status: string;
  updated_at: string;
};

// 我的回報（即時，不暫存）
export async function getMyReports(memberId: string, fromDate?: string): Promise<Report[]> {
  let q = db()
    .from("reports")
    .select("id, report_date, slot, trips, income, status, updated_at")
    .eq("member_id", memberId)
    .order("report_date", { ascending: false });
  if (fromDate) q = q.gte("report_date", fromDate);
  const { data, error } = await q;
  if (error) throw error;
  return (data as Report[]).map((r) => ({ ...r, slot: normalizeSlot(r.slot) }));
}
export type Onboarding = {
  member_id: string;
  prior_uber: boolean;
  registered_on: string | null;
  start_trips: number | null;
  start_as_of: string | null;
};

export async function getOnboarding(memberId: string): Promise<Onboarding | null> {
  const { data, error } = await db()
    .from("onboarding")
    .select("member_id, prior_uber, registered_on, start_trips, start_as_of")
    .eq("member_id", memberId)
    .maybeSingle();
  if (error) throw error;
  return data as Onboarding | null;
}

// 「找不到自己？」清單：備註「待確認全名」、還沒補手機的人。只給暱稱和組別，不給其他資料。
// 登入頁人人會開，暫存 2 分鐘；名單有變時 revalidateTag(MEMBERS_TAG) 立刻清掉
export const getClaimables = unstable_cache(
  async (): Promise<{ id: string; nickname: string; group: string }[]> => {
    const [{ data, error }, groups] = await Promise.all([
      db().from("members").select("id, name, group_no").eq("note", NICK_ONLY_NOTE).is("phone", null).is("phone_alt", null).is("left_at", null).order("name"),
      getGroups(),
    ]);
    if (error) throw error;
    return (data ?? []).map((m) => ({ id: m.id, nickname: m.name, group: groupLabel(groups, m.group_no).group }));
  },
  ["claimables"],
  { revalidate: 120, tags: [MEMBERS_TAG] },
);

export { SLOTS, type Slot } from "./slots";
