// 時間規則（純計算，不碰資料庫，有測試：uber-time.test.ts）
// - 日期一律用台灣時間的 'YYYY-MM-DD' 字串
// - Uber 週：週一到週日，下週一 04:00（week_cutoff_hour）換週
// - 上一週的回報和工時可以補填、修改到下週一中午 12:00（week_lock_hour）才鎖（2026/11/22 使用者要求）
// - 不能填未來的日期（以台灣日曆日為準）
// - 比賽最後一天（comp_end，1/15）之後的日期不能填；全部回報在 final_deadline（1/16 12:00）截止

export type TimeRules = {
  comp_start: string;
  comp_end: string;
  final_deadline: string; // ISO 時間
  freeze_at: string;
  week_cutoff_hour: number;
  week_lock_hour?: number; // 沒設定時用 12
};

const TZ_OFFSET_MS = 8 * 3600_000;
const DAY_MS = 86400_000;

// 台灣時間的今天
export function taipeiToday(now: Date): string {
  return new Date(now.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}

// b − a 的天數
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY_MS);
}

// 這一天所在 Uber 週的週一
export function mondayOf(date: string): string {
  const dow = new Date(date + "T00:00:00Z").getUTCDay(); // 0＝週日
  return addDays(date, -((dow + 6) % 7));
}

// 這一天的回報可以改到什麼時候（下週一中午 12:00，但不超過最後截止 1/16 12:00）
export function editDeadline(date: string, rules: TimeRules): Date {
  const nextMonday = addDays(mondayOf(date), 7);
  const cutoff = new Date(Date.parse(nextMonday + "T00:00:00Z") + (rules.week_lock_hour ?? 12) * 3600_000 - TZ_OFFSET_MS);
  const final = new Date(rules.final_deadline);
  return cutoff < final ? cutoff : final;
}

export type DateCheck = { ok: true } | { ok: false; reason: string };

export function checkReportDate(date: string, now: Date, rules: TimeRules): DateCheck {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, reason: "日期格式不對。" };
  if (date > taipeiToday(now)) return { ok: false, reason: "不能回報還沒到的日期。" };
  if (date > rules.comp_end) return { ok: false, reason: "比賽已經結束，這一天不能回報。" };
  if (now >= editDeadline(date, rules)) return { ok: false, reason: "這一週已經鎖住，不能再補填或修改（上一週的回報只能補到週一中午 12:00）。有問題請在群組留言並 @管理員。" };
  return { ok: true };
}

// 現在可以回報的日期（新到舊）
export function reportableDates(now: Date, rules: TimeRules): string[] {
  const today = taipeiToday(now);
  const out: string[] = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, -i);
    if (checkReportDate(d, now, rules).ok) out.push(d);
  }
  return out;
}

export function isFrozen(now: Date, rules: TimeRules): boolean {
  return now >= new Date(rules.freeze_at);
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

// 11/24（二）
export function formatDate(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WEEKDAYS[d.getUTCDay()]}）`;
}

// 11/30（一）04:00
export function formatDateTime(t: Date): string {
  const local = new Date(t.getTime() + TZ_OFFSET_MS);
  const date = local.toISOString().slice(0, 10);
  const hh = String(local.getUTCHours()).padStart(2, "0");
  const mm = String(local.getUTCMinutes()).padStart(2, "0");
  return `${formatDate(date)} ${hh}:${mm}`;
}

// 這個 Uber 週的週一到週日（2026/11/20 使用者要求：日期列一次列出七天，未來的反灰）
// Uber 週一 04:00 才換週，所以週一凌晨 0–4 點看到的還是上一週
export type WeekDay = { value: string; isToday: boolean; enabled: boolean };
export function uberWeekDays(now: Date, rules: TimeRules): WeekDay[] {
  const uberToday = taipeiToday(new Date(now.getTime() - rules.week_cutoff_hour * 3600_000));
  const monday = mondayOf(uberToday);
  const today = taipeiToday(now);
  return Array.from({ length: 7 }, (_, i) => {
    const value = addDays(monday, i);
    return { value, isToday: value === today, enabled: checkReportDate(value, now, rules).ok };
  });
}

// 回報頁的日期列（2026/11/22）：這個 Uber 週七天；上一週還沒鎖（週一 04:00～12:00）時，前面再加上一週七天，
// 上一週的日子 late=true，畫面標「補填到今天 12:00」
export type ReportDay = WeekDay & { late: boolean };
export function reportDays(now: Date, rules: TimeRules): ReportDay[] {
  const week = uberWeekDays(now, rules);
  const prevMonday = addDays(week[0].value, -7);
  const prev = Array.from({ length: 7 }, (_, i) => addDays(prevMonday, i)).map((value) => ({
    value,
    isToday: false,
    enabled: checkReportDate(value, now, rules).ok,
    late: true,
  }));
  const current = week.map((d) => ({ ...d, late: false }));
  return prev.some((d) => d.enabled) ? [...prev, ...current] : current;
}

// 「11/20」與「（五）」分開給畫面排版用
export function dateParts(date: string): { md: string; wd: string } {
  const d = new Date(date + "T00:00:00Z");
  return { md: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, wd: `（${WEEKDAYS[d.getUTCDay()]}）` };
}

// 回報面板的日期列（2026/11/24 使用者要求）：上一週七天＋這一週七天，一直都列出來
// - 上一週還沒鎖（週一 04:00～12:00）：標「可補」；鎖了：加 🔒，只能看、不能改
// - 還沒到的日子也加 🔒
export function sheetDays(now: Date, rules: TimeRules): ReportDay[] {
  const week = uberWeekDays(now, rules);
  const prevMonday = addDays(week[0].value, -7);
  const prev = Array.from({ length: 7 }, (_, i) => addDays(prevMonday, i)).map((value) => ({
    value,
    isToday: false,
    enabled: checkReportDate(value, now, rules).ok,
    late: true,
  }));
  return [...prev, ...week.map((d) => ({ ...d, late: false }))];
}

// 截止時間的寫法：{ date: "11/30（一）", time: "中午 12:00" }
export function deadlineParts(t: Date): { date: string; time: string } {
  const [date, hm] = formatDateTime(t).split(" ");
  const h = Number(hm.slice(0, 2));
  const time = h === 12 ? `中午 ${hm}` : h === 0 && hm === "00:00" ? "凌晨 00:00" : h < 12 ? `上午 ${hm}` : `下午 ${hm}`;
  return { date, time };
}

// 還剩多久：「2 小時 34 分」「34 分」「不到 1 分」；超過一天寫「1 天 3 小時」
export function remainText(ms: number): string {
  if (ms <= 0) return "0 分";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "不到 1 分";
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return h ? `${d} 天 ${h} 小時` : `${d} 天`;
  return h ? (m ? `${h} 小時 ${m} 分` : `${h} 小時`) : `${m} 分`;
}
