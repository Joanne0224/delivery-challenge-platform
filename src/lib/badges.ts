// 三套徽章（2026/11/25 改版階段 2）：只在畫面上算，不寫資料庫
// - 新手里程碑：第一趟、20、40、60、80 趟（只有新手；算新手進度的趟數）
// - 工時：8 小時達人（一天工時 ≥ 每天目標）、一週 40 小時（一個 Uber 週 ≥ 每週目標）；可以拿很多次，顯示次數
// - 外送王累計（所有人都能拿）：起步 50、穩定 150、拚勁 300、狂人 500、爐火純青 700、登峰造極 1,000 趟
//   門檻放在系統設定 settings.king_badge_thresholds，沒設就用預設值

export type BadgeArt =
  | "first-trip"
  | "bolt"
  | "gift"
  | "flame"
  | "crown"
  | "clock"
  | "calendar"
  | "king-start"
  | "king-steady"
  | "king-drive"
  | "king-crazy"
  | "king-pure"
  | "king-peak";

export type Badge = {
  id: string;
  art: BadgeArt;
  title: string; // 「第一趟」「20 趟」「起步」
  sub: string; // 「踏出第一步」「50 趟」
  earned: boolean;
  times?: number; // 工時徽章拿了幾次
  gap?: number; // 還差幾趟（沒拿到的里程碑）
};

export const DEFAULT_KING_THRESHOLDS = [50, 150, 300, 500, 700, 1000];
const KING_NAMES: { art: BadgeArt; title: string }[] = [
  { art: "king-start", title: "起步" },
  { art: "king-steady", title: "穩定" },
  { art: "king-drive", title: "拚勁" },
  { art: "king-crazy", title: "狂人" },
  { art: "king-pure", title: "爐火純青" },
  { art: "king-peak", title: "登峰造極" },
];

// 系統設定裡的門檻：要 6 個由小到大的正整數，不合格就用預設值
export function kingThresholds(v: unknown): number[] {
  if (!Array.isArray(v) || v.length !== KING_NAMES.length) return DEFAULT_KING_THRESHOLDS;
  const n = v.map(Number);
  const ok = n.every((x, i) => Number.isInteger(x) && x > 0 && (i === 0 || x > n[i - 1]));
  return ok ? n : DEFAULT_KING_THRESHOLDS;
}

const fmt = (n: number) => n.toLocaleString("en-US");

export function noviceBadges(done: number, target: number): Badge[] {
  const steps: { at: number; art: BadgeArt; title: string; sub: string }[] = [
    { at: 1, art: "first-trip", title: "第一趟", sub: "踏出第一步" },
    { at: 20, art: "bolt", title: "20 趟", sub: "越騎越順" },
    { at: 40, art: "gift", title: "40 趟", sub: "新手獎勵 $800" },
    { at: 60, art: "flame", title: "60 趟", sub: "火力全開" },
    { at: target, art: "crown", title: `${target} 趟`, sub: "新手畢業" },
  ];
  return steps.map((s) => ({ id: `novice-${s.at}`, art: s.art, title: s.title, sub: s.sub, earned: done >= s.at, gap: done >= s.at ? undefined : s.at - done }));
}

// dayMinutes：每天的工時（分鐘）；weekMinutes：每個 Uber 週的工時；目標用小時
export function hoursBadges(dayMinutes: number[], weekMinutes: number[], dailyHours: number, weeklyHours: number): Badge[] {
  const days = dayMinutes.filter((m) => m >= dailyHours * 60).length;
  const weeks = weekMinutes.filter((m) => m >= weeklyHours * 60).length;
  return [
    { id: "hours-day", art: "clock", title: `${dailyHours} 小時達人`, sub: `一天工時 ${dailyHours} 小時`, earned: days > 0, times: days },
    { id: "hours-week", art: "calendar", title: `一週 ${weeklyHours} 小時`, sub: `一週工時 ${weeklyHours} 小時`, earned: weeks > 0, times: weeks },
  ];
}

export function kingBadges(total: number, thresholds: number[]): Badge[] {
  return KING_NAMES.map((k, i) => {
    const at = thresholds[i];
    const earned = total >= at;
    return { id: `king-${i}`, art: k.art, title: k.title, sub: `${fmt(at)} 趟`, earned, gap: earned ? undefined : at - total };
  });
}

// 下一個還沒拿到的累計徽章（顯示「再 N 趟拿『穩定』」）
export function nextBadge(list: Badge[]): Badge | null {
  return list.find((b) => !b.earned) ?? null;
}

// 剛拿到的徽章（2026/11/25）：比對送出前、送出後，之前沒有、現在有的才算；不用資料表，所以同一枚只在跨過門檻那次跳出來
export type NewBadge = { id: string; art: BadgeArt; title: string; sub: string; cheer: string };

export function newlyEarned(before: Badge[], after: Badge[]): NewBadge[] {
  const had = new Set(before.filter((b) => b.earned).map((b) => b.id));
  return after
    .filter((b) => b.earned && !had.has(b.id))
    .map((b) => {
      const next = after.find((x) => !x.earned && x.gap != null);
      const cheer = b.art === "clock" || b.art === "calendar" ? `${b.title}！每天一趟，越跑越近 💪` : next ? `${b.title}！再 ${next.gap!.toLocaleString("en-US")} 趟拿『${next.title}』` : `${b.title}！這一套全部解鎖了 👑`;
      return { id: b.id, art: b.art, title: b.title, sub: b.sub, cheer };
    });
}

// 工時徽章用：每天、每個 Uber 週（週一開始）的工時（分鐘）
export function minutesByDayAndWeek(rows: { date: string; minutes: number }[], mondayOf: (d: string) => string): { days: number[]; weeks: number[] } {
  const weeks = new Map<string, number>();
  for (const r of rows) weeks.set(mondayOf(r.date), (weeks.get(mondayOf(r.date)) ?? 0) + r.minutes);
  return { days: rows.map((r) => r.minutes), weeks: [...weeks.values()] };
}

// 已經拿到的全部徽章，當成「剛拿到」來顯示（補發慶祝用，2026/11/25）
export function earnedAsNew(list: Badge[]): NewBadge[] {
  return newlyEarned(list.map((b) => ({ ...b, earned: false })), list);
}

// 補發慶祝：還沒在這支手機上看過的（記在 localStorage，一人一份）
export const seenKey = (memberId: string) => `dk-badges-seen:${memberId}`;
export function unseenBadges(earned: NewBadge[], seen: string[]): NewBadge[] {
  const s = new Set(seen);
  return earned.filter((b) => !s.has(b.id));
}
