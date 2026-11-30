import { addDays } from "./uber-time";

// 🔥 連續回報天數（純計算，有測試：streak.test.ts）
// 從今天往回數，每天至少一筆回報就算；今天還沒回報時從昨天開始數（今天還有機會，不算斷掉）
export function reportStreak(reportDates: string[], today: string): { days: number; reportedToday: boolean } {
  const set = new Set(reportDates);
  const reportedToday = set.has(today);
  let d = reportedToday ? today : addDays(today, -1);
  let days = 0;
  while (set.has(d)) {
    days++;
    d = addDays(d, -1);
  }
  return { days, reportedToday };
}
