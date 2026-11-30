// 展示關懷長畫面上的假組員（2026/11/23）：只在程式裡，不寫進資料庫，所以不會進排行榜、統計和備份。
// 只有組員頁確認過 isDemoLeader（帳號 ID）才會呼叫。
import type { TeamMember } from "./team";
import { DEMO_GROUP_NO } from "./demo-accounts";
import { addDays } from "./uber-time";

type Earn = TeamMember["earn"];
const earn = (workDays: number, completeDays: number, income: number, rate: number | null, perTrip: number | null, missing: string[] = []): Earn => ({ workDays, completeDays, income, extra: 0, rateShort: false, rate, perTrip, missing });

export function demoTeam(today: string): TeamMember[] {
  const base = { group_no: DEMO_GROUP_NO, isLeader: false, novice: null, setupDone: true, login: "ready" as const, isStudent: true, weekReported: true, zeroIncomeDays: [] as string[], incomeZeroFilled: false, extraFor: "", extraTotal: 0, onDutySince: null };
  return [
    { ...base, id: "demo-member-1", name: "示範阿凱", reportedToday: true, todayTrips: 6, weekTrips: 48, weekMinutes: 42 * 60, totalTrips: 120, todayIncome: 1050, earn: earn(6, 6, 8400, 200, 175) },
    { ...base, id: "demo-member-2", name: "示範小安", reportedToday: true, todayTrips: 3, weekTrips: 34, weekMinutes: 31 * 60, totalTrips: 88, todayIncome: 520, earn: earn(5, 5, 5890, 190, 173) },
    { ...base, id: "demo-member-3", name: "示範阿哲", reportedToday: false, todayTrips: 0, weekTrips: 20, weekMinutes: 18 * 60, totalTrips: 46, todayIncome: null, earn: earn(4, 3, 2880, 160, 144, [addDays(today, -1)]) },
    {
      ...base,
      id: "demo-member-4",
      name: "示範小晴",
      reportedToday: true,
      todayTrips: 4,
      weekTrips: 28,
      weekMinutes: 26 * 60,
      totalTrips: 52,
      todayIncome: 700,
      earn: earn(5, 5, 4680, 180, 167),
      novice: { status: "on_track", deadline: addDays(today, 18), done: 52, remaining: 28, daysLeft: 18, perDay: 2 },
    },
    { ...base, id: "demo-member-5", name: "示範阿寶", weekReported: false, reportedToday: false, todayTrips: 0, weekTrips: 0, weekMinutes: 0, totalTrips: 0, todayIncome: null, setupDone: false, login: "none", earn: earn(0, 0, 0, null, null) },
  ];
}
