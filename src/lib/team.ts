import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./supabase";
import { getGroups, getStandings, STANDINGS_TAG, TEAM_TAG, type Group } from "./data";
import { getActiveSettings } from "./test-mode";
import { getExtraIncome, getOpenSessions, getWorkHours } from "./work-hours";
import { computeNovice, type NoviceProgress } from "./novice";
import { addDays, uberWeekDays } from "./uber-time";
import { coverOf, coverTo, earliestCover, partsLabel, subsidyByWeek } from "./subsidy";
import { weekEarnings, type WeekEarnings } from "./earnings";
import type { Settings } from "./settings";
import type { Member } from "./session";
import { can } from "./permissions";
import { loginState, type LoginState } from "./login-state";
import { competitionWeekTrips, inCompetition } from "./home";
import { featuresForAll } from "./features";

// 關懷長「我的組員」與大隊長、管理員的各組總覽（2026/11/21）
// - 今天完成回報：今天有回報趟數或填了工時
// - 本週工時達標：這個 Uber 週（週一到週日）工時 ≥ 每週目標（40 小時）
// - 新手 80 趟：之前註冊過 Uber 的人不算
// 退出的人、測試帳號不列。

export type TeamMember = {
  id: string;
  name: string;
  group_no: number | null;
  isLeader: boolean;
  reportedToday: boolean;
  todayTrips: number;
  weekTrips: number;
  weekMinutes: number;
  totalTrips: number; // 外送王累計（排行榜同一套算法）
  novice: NoviceProgress | null; // null＝之前註冊過，不追新手
  setupDone: boolean; // 做過首次設定
  login: LoginState; // ⚪ 還沒登入、🟡 登入了沒設定、🟢 已就緒
  todayIncome: number | null; // 今天外送收入（沒填是 null）
  extraFor: string; // 本週分到的補貼補的是哪兩週（「補 11/9～11/22」）
  extraTotal: number; // 補貼入帳總額（全部入帳，含開跑前、沒外送時間只記金額的部分；2026/11/28）
  earn: WeekEarnings; // 本週外送收入、時薪、平均每趟、資料完整天數、收入未填的日子（2026/11/22）
  isStudent: boolean; // 有「學員」身分（提醒名單只列學員）
  weekReported: boolean; // 這個 Uber 週（週一到週日）有回報任何趟數（2026/11/25 提醒名單；第一週含 11/23）
  zeroIncomeDays: string[]; // 這週今天以前（含今天）有上線時間、但收入是 0 或沒填的日子（2026/11/25 提醒名單）
  incomeZeroFilled: boolean; // 上面那些日子裡有「填了 0」的（提醒文字改成「收入確認」）
  onDutySince: string | null; // 🛵 外送中（打卡計時中，2026/11/27）：開始的時間
};

export type TeamStats = { members: number; reportedToday: number; hoursMet: number; hoursRate: number; totalTrips: number; noviceDone: number; noviceBehind: number };

// 這個人看得到哪些組：大隊長、管理員看全部；外送關懷長看自己帶的組
export function visibleGroups(me: Pick<Member, "id" | "roles" | "group_no">, groups: Group[]): { all: boolean; nos: number[] } {
  if (can(me, "view_all_details")) return { all: true, nos: groups.map((g) => g.no) };
  if (can(me, "view_group_details")) {
    const led = groups.filter((g) => g.care_leader_id === me.id).map((g) => g.no);
    return { all: false, nos: led.length ? led : me.group_no ? [me.group_no] : [] };
  }
  return { all: false, nos: [] };
}

// 分頁讀全部（Supabase 一次最多回 1000 列）
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

// 組員頁、匯出共用暫存 60 秒（同一群人不用每個關懷長打開都重算一次）；key 含「今天」，換日自動重算。
// 有人回報（STANDINGS_TAG）、填工時、改名單、做首次設定（TEAM_TAG）時立刻清掉。
export const loadTeam = unstable_cache(
  async (groupNos: number[], withUngrouped: boolean, today: string): Promise<TeamMember[]> => computeTeam(await getActiveSettings(), groupNos, withUngrouped, today),
  ["team-v5"], // 2026/11/27 加了補貼、外送中，換名字免得讀到舊暫存
  { revalidate: 60, tags: [STANDINGS_TAG, TEAM_TAG] },
);

// withUngrouped：大隊長、管理員看「全體」時，待分組的人也算進去
async function computeTeam(settings: Settings, groupNos: number[], withUngrouped: boolean, todayKey: string): Promise<TeamMember[]> {
  if (!groupNos.length && !withUngrouped) return [];
  const now = new Date();
  const today = todayKey;
  const week = uberWeekDays(now, settings).map((d) => d.value);
  // 本週工時、收入、時薪、工時達標只算比賽期間（第一週從 11/24 起），跟學員「我的紀錄」、首頁一致（2026/11/25）
  const compWeek = week.filter((d) => inCompetition(d, settings.comp_start, settings.comp_end, settings.test_mode));

  const [members, groups, standings] = await Promise.all([
    fetchAll<{ id: string; name: string; group_no: number | null; roles: string[]; phone_bound_at: string | null }>((a, b) =>
      (withUngrouped ? db().from("members").select("id, name, group_no, roles, phone_bound_at").or(`group_no.in.(${groupNos.join(",")}),group_no.is.null`) : db().from("members").select("id, name, group_no, roles, phone_bound_at").in("group_no", groupNos)).is("left_at", null).eq("is_test", false).order("name").range(a, b),
    ),
    getGroups(),
    getStandings(),
  ]);
  const ids = members.map((m) => m.id);
  if (!ids.length) return [];

  const onboarding = await fetchAll<{ member_id: string; prior_uber: boolean; registered_on: string | null; start_trips: number | null; start_as_of: string | null }>((a, b) =>
    db().from("onboarding").select("member_id, prior_uber, registered_on, start_trips, start_as_of").in("member_id", ids).range(a, b),
  );
  // 回報：從新手最早的註冊日（或這週一）起，到今天
  const earliest = [week[0], ...onboarding.filter((o) => !o.prior_uber && o.registered_on).map((o) => o.registered_on!)].sort()[0];
  // 補貼（2026/11/28 算進補的那兩週）：先讀這些人全部的補貼，工時從最早一筆補到這週的週一起讀
  const extras = featuresForAll(settings).extra ? await getExtraIncome(ids) : [];
  const touching = extras.filter((x) => coverOf(x) <= week[6] && coverTo(coverOf(x)) >= week[0]);
  const hoursFrom = [week[0], earliestCover(touching) ?? week[0]].sort()[0];
  const [reports, hours, onDuty] = await Promise.all([
    fetchAll<{ member_id: string; report_date: string; trips: number }>((a, b) =>
      db().from("reports").select("member_id, report_date, trips").in("member_id", ids).gte("report_date", earliest).lte("report_date", addDays(today, 1)).order("id").range(a, b),
    ),
    getWorkHours(hoursFrom, week[6], ids),
    // 補貼、外送中：開關關著時不讀（2026/11/28），時薪照舊、不顯示外送中
    featuresForAll(settings).punch ? getOpenSessions(ids) : Promise.resolve([]),
  ]);

  const leaders = new Set(groups.map((g) => g.care_leader_id));
  const totals = new Map(standings.rows.map((r) => [r.member_id, r.total]));
  return members.map((m) => {
    const mine = reports.filter((r) => r.member_id === m.id);
    const ob = onboarding.find((o) => o.member_id === m.id);
    const todayTrips = mine.filter((r) => r.report_date === today).reduce((s, r) => s + r.trips, 0);
    const allHours = hours.filter((h) => h.member_id === m.id); // 含補貼補的前幾週（分配用）
    const myHours = allHours.filter((h) => h.work_date >= week[0]); // 這週
    const hourOn = (d: string) => allHours.find((h) => h.work_date === d);
    const myExtras = extras.filter((x) => x.member_id === m.id);
    const counts = (d: string) => inCompetition(d, settings.comp_start, settings.comp_end, settings.test_mode);
    const sub = subsidyByWeek(
      myExtras.filter((x) => touching.includes(x)),
      (d) => hourOn(d)?.uber_minutes ?? 0,
      counts,
    ).get(week[0]);
    const extra = sub?.amount ?? 0;
    const earn = weekEarnings(
      compWeek
        .filter((d) => d <= today)
        .map((d) => ({ date: d, trips: mine.filter((r) => r.report_date === d).reduce((s, r) => s + r.trips, 0), uber: hourOn(d)?.uber_minutes ?? 0, income: hourOn(d)?.income ?? null })),
      today,
      extra,
    );
    return {
      isStudent: m.roles.includes("學員"),
      weekReported: mine.some((r) => r.trips > 0 && week.includes(r.report_date)),
      incomeZeroFilled: myHours.some((h) => h.work_date <= today && h.uber_minutes > 0 && h.income === 0),
      zeroIncomeDays: myHours.filter((h) => h.work_date <= today && h.uber_minutes > 0 && !h.income).map((h) => h.work_date).sort(),
      todayIncome: hourOn(today)?.income ?? null,
      earn,
      extraFor: sub ? partsLabel(sub.parts) : "",
      extraTotal: myExtras.reduce((s, x) => s + x.amount, 0), // 補貼入帳總額（含只記金額、沒算時薪的部分）
      onDutySince: onDuty.find((o) => o.member_id === m.id)?.started_at ?? null,
      id: m.id,
      name: m.name,
      group_no: m.group_no,
      isLeader: leaders.has(m.id),
      todayTrips,
      reportedToday: todayTrips > 0 || myHours.some((h) => h.work_date === today && h.uber_minutes + h.job_minutes > 0),
      weekTrips: competitionWeekTrips(mine, week, settings.comp_start, settings.comp_end, settings.test_mode), // 第一週從 11/24 算，跟學員首頁一致
      weekMinutes: myHours.filter((h) => compWeek.includes(h.work_date)).reduce((s, h) => s + h.uber_minutes + h.job_minutes, 0),
      totalTrips: totals.get(m.id) ?? 0,
      setupDone: !!ob,
      login: loginState(m.phone_bound_at, !!ob),
      novice:
        ob && !ob.prior_uber
          ? computeNovice({
              registeredOn: ob.registered_on,
              startTrips: ob.start_trips ?? 0,
              startAsOf: ob.start_as_of,
              reports: mine,
              today,
              days: settings.novice_days,
              target: settings.novice_target,
            })
          : null,
    };
  });
}

export function teamStats(list: TeamMember[], weeklyTargetHours: number): TeamStats {
  const n = list.length;
  const hoursMet = list.filter((m) => m.weekMinutes >= weeklyTargetHours * 60).length;
  return {
    members: n,
    reportedToday: list.filter((m) => m.reportedToday).length,
    hoursMet,
    hoursRate: n ? Math.round((hoursMet / n) * 100) : 0,
    totalTrips: list.reduce((s, m) => s + m.totalTrips, 0),
    noviceDone: list.filter((m) => m.novice?.status === "done").length,
    noviceBehind: list.filter((m) => m.novice?.status === "behind" || m.novice?.status === "expired").length,
  };
}
