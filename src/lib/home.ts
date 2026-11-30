// 首頁改版的計算（純計算，瀏覽器和伺服器共用，有測試：home.test.ts；2026/11/23）
import type { DayHours } from "./hours";
import { dayTotal } from "./hours";
import { weekEarnings } from "./earnings";
import { rankStandings, type RankedRow, type StandingRow } from "./standings";
import { addDays, dateParts, mondayOf } from "./uber-time";
import { partsLabel, subsidyByWeek, type SubsidyRow } from "./subsidy";

// income：這週外送收入加總；一天都沒填是 null（畫面寫「還沒填」），填 0 就是 0
// preTrips：這週開跑前（第一週的 11/23）的趟數，不算外送王，另外寫；from／to：工時、收入、時薪算的日子（開跑那天起、到今天）
// extra：分配到這週的補貼（2026/11/28 改成算進補的那兩週，lib/subsidy.ts；rate 已含）；extraFor：「補 11/9～11/22」
// rateShort：外送時間未滿 30 分鐘，時薪寫「—」
export type WeekSummary = { no: number; monday: string; label: string; trips: number; minutes: number; rate: number | null; rateShort: boolean; income: number | null; extra: number; extraFor: string; preTrips: number; from: string; to: string };

// 這一天算不算外送王：比賽期間才算；測試中不分日期都算
export const inCompetition = (date: string, compStart: string, compEnd: string, testing: boolean) => testing || (date >= compStart && date <= compEnd);

// 這週的外送王趟數（組員頁、匯出用，跟學員首頁同一套算法；2026/11/23）
export function competitionWeekTrips(reports: { report_date: string; trips: number }[], week: string[], compStart: string, compEnd: string, testing: boolean): number {
  return reports.filter((r) => week.includes(r.report_date) && inCompetition(r.report_date, compStart, compEnd, testing)).reduce((s, r) => s + r.trips, 0);
}

// 從開跑那週到這週，每週的外送王趟數、工時、時薪。
// 第 1 週的 11/23 不算外送王（只算新手），所以趟數只算比賽期間；測試中不分日期都算。
export function buildWeeks(i: {
  compStart: string;
  compEnd: string;
  currentMonday: string;
  testing: boolean;
  today: string;
  reports: { report_date: string; trips: number }[];
  hours: Record<string, DayHours>;
  subsidies?: SubsidyRow[]; // 補貼（hours 要讀到補的那幾週）
}): WeekSummary[] {
  const first = mondayOf(i.compStart);
  const last = [i.currentMonday, mondayOf(i.compEnd)].sort()[0];
  const counts = (d: string) => inCompetition(d, i.compStart, i.compEnd, i.testing);
  const bySub = subsidyByWeek(i.subsidies ?? [], (d) => i.hours[d]?.uber ?? 0, counts);
  const out: WeekSummary[] = [];
  for (let monday = first, no = 1; no === 1 || monday <= last; monday = addDays(monday, 7), no++) {
    const all = Array.from({ length: 7 }, (_, n) => addDays(monday, n));
    // 2026/11/25 使用者要求：趟數、工時、收入、時薪都只算比賽期間（第一週從 11/24 起），11/23 只在每天明細顯示
    const days = all.filter(counts);
    const tripsOn = (d: string) => i.reports.filter((r) => r.report_date === d).reduce((s, r) => s + r.trips, 0);
    const sub = bySub.get(monday);
    const extra = sub?.amount ?? 0;
    const earn = weekEarnings(
      days.map((d) => ({ date: d, trips: tripsOn(d), uber: i.hours[d]?.uber ?? 0, income: i.hours[d]?.income ?? null })),
      i.today,
      extra,
    );
    const upTo = [all[6], i.today].sort()[0];
    out.push({
      no,
      monday,
      label: `${dateParts(monday).md}–${dateParts(all[6]).md}`,
      trips: days.reduce((s, d) => s + tripsOn(d), 0),
      minutes: days.reduce((s, d) => s + dayTotal(i.hours[d]), 0),
      rate: earn.rate,
      rateShort: earn.rateShort,
      income: days.some((d) => i.hours[d]?.income != null) ? earn.income : null,
      extra,
      extraFor: sub ? partsLabel(sub.parts) : "",
      preTrips: all.filter((d) => !counts(d)).reduce((s, d) => s + tripsOn(d), 0),
      from: days[0] ?? monday,
      to: days.length ? [days[days.length - 1], upTo].sort()[0] : upTo,
    });
  }
  return out;
}

// 新手獎勵的三個點（今天先放這裡，階段 2 搬到系統設定）；獎金資格與金額以 Uber App 為準
export const NOVICE_BONUS = [
  { trips: 1, amount: 200 },
  { trips: 40, amount: 800 },
  { trips: 80, amount: 1600 },
] as const;

// 第一重推薦獎金：跑滿 80 趟，關懷長全額轉給你（金額以 Uber App 為準，2026/11/25）
export const REFERRAL_BONUS = { min: 4000, max: 8000 } as const;

export type NextBonus = { gap: number; amount: number; at: number };

// 離得最近、還沒拿到的獎勵；回報面板、慶祝卡、首頁新手卡都用這一套
export function nextNoviceBonus(done: number): NextBonus | null {
  const t = NOVICE_BONUS.find((b) => done < b.trips);
  return t ? { gap: t.trips - done, amount: t.amount, at: t.trips } : null;
}

// 展示學員（測試帳號）不上排行榜；錄影時要看得到名次，只在他自己的畫面上把他放進名單算一次
export function placeSelf(rows: RankedRow[], me: { id: string; name: string; group_no: number | null }, total: number, lastAt: string | null): RankedRow[] {
  const others: StandingRow[] = rows.filter((r) => r.member_id !== me.id);
  return rankStandings([...others, { member_id: me.id, name: me.name, group_no: me.group_no, total, last_report_at: lastAt }]);
}

// 錄影用的假名次（2026/11/23 使用者要求）：只在展示新手、展示老手自己的畫面上算，不寫進資料庫、不影響真實排行榜。
// 展示新手累計 18 趟 → 第 5 名、再 3 趟超過第 4 名（20 趟）。假名單的人不會顯示在任何畫面上。
export const DEMO_LADDER = [41, 33, 26, 20, 12, 9, 7, 5, 4, 3, 2, 2, 1, 1];

export function demoLadder(me: { id: string; name: string; group_no: number | null }, total: number): RankedRow[] {
  const fake: StandingRow[] = DEMO_LADDER.map((t, i) => ({ member_id: `demo-ladder-${i}`, name: `示範名次${i + 1}`, group_no: null, total: t, last_report_at: "2026-11-24T00:00:00.000Z" }));
  return rankStandings([...fake, { member_id: me.id, name: me.name, group_no: me.group_no, total, last_report_at: "2026-11-24T23:59:59.000Z" }]);
}

// 3:10（首頁工作卡收合時那一行）
export const clock = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

// 主角區小騎士在路上的位置（%）：離前一名越近越靠右；留邊不蓋到牌子
export function riderPosition(total: number, toPass: number | null): number {
  if (toPass == null) return total > 0 ? 72 : 8;
  const p = total / (total + toPass);
  return Math.round(8 + p * 64);
}
