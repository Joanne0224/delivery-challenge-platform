import { addDays, diffDays } from "./uber-time";

// 新手 80 趟進度（純計算，有測試：novice.test.ts）
// - 截止日 ＝ 註冊日 ＋ 20 天
// - 已完成 ＝ 起始趟數（到首次設定前一天為止）＋ 首次設定當天起、截止日（含）以前的回報
// - 每天還要跑 ＝ 還差趟數 ÷ 剩餘天數（今天到截止日，含今天）

export type NoviceInput = {
  registeredOn: string | null; // 還沒註冊 Uber 時為 null
  startTrips: number;
  startAsOf: string | null; // 起始趟數算到哪一天
  reports: { report_date: string; trips: number }[];
  today: string;
  days: number; // 20
  target: number; // 80
};

export type NoviceStatus = "not_registered" | "done" | "on_track" | "behind" | "expired";

export type NoviceProgress = {
  status: NoviceStatus;
  deadline: string | null;
  done: number;
  remaining: number;
  daysLeft: number;
  perDay: number | null;
};

export function computeNovice(i: NoviceInput): NoviceProgress {
  if (!i.registeredOn) {
    return { status: "not_registered", deadline: null, done: i.startTrips, remaining: i.target, daysLeft: i.days, perDay: null };
  }
  const deadline = addDays(i.registeredOn, i.days);
  const from = [i.registeredOn, i.startAsOf ? addDays(i.startAsOf, 1) : i.registeredOn].sort().at(-1)!;
  const reported = i.reports
    .filter((r) => r.report_date >= from && r.report_date <= deadline)
    .reduce((sum, r) => sum + r.trips, 0);
  const done = i.startTrips + reported;
  const remaining = Math.max(0, i.target - done);
  const daysLeft = Math.max(0, diffDays(i.today, deadline) + 1);

  if (remaining === 0) return { status: "done", deadline, done, remaining, daysLeft, perDay: null };
  if (daysLeft === 0) return { status: "expired", deadline, done, remaining, daysLeft, perDay: null };

  // 跟得上：照平均速度，到今天（含）應該完成的趟數
  const elapsed = Math.min(i.days, diffDays(i.registeredOn, i.today) + 1);
  const expected = Math.ceil((i.target * Math.max(0, elapsed)) / i.days);
  return {
    status: done >= expected ? "on_track" : "behind",
    deadline,
    done,
    remaining,
    daysLeft,
    perDay: Math.ceil(remaining / daysLeft),
  };
}
