// 外送收入與時薪（純計算，瀏覽器和伺服器共用，有測試：earnings.test.ts；2026/11/22）
// - 今天時薪＝外送收入 ÷ 外送時間，四捨五入到元；外送時間是 0 或收入沒填就不算
// - 本週時薪、平均每趟只算「外送時間和收入都有填」的日子（資料完整的日子）
// - 2026/11/27 補貼／其他收入：每週時薪、開跑至今平均時薪＝（外送收入＋補貼）÷ 外送時間；每天時薪、平均每趟不含補貼
// - 2026/11/27「外送上線時間」改叫「外送時間」（打卡加總或手動填），資料欄位仍是 uber
// - 收入和時薪只給自己、關懷長、大隊長看，不排名
// - 2026/11/28 外送時間未滿 30 分鐘不算時薪（顯示「—」＋「外送時間滿 30 分鐘才計算」），每天、每週都一樣
// - 2026/11/28 補貼改成算進「補的那兩週」（lib/subsidy.ts 分配），weekEarnings 的 extra 是分配到這週的金額

// 一天的資料：趟數（那天回報加總）、外送分鐘、外送收入（沒填是 null）
export type EarnDay = { date: string; trips: number; uber: number; income: number | null };

export const MIN_RATE_MINUTES = 30;
export const SHORT_RATE_NOTE = "外送時間滿 30 分鐘才計算";

export function hourlyRate(income: number | null | undefined, uberMinutes: number): number | null {
  if (income == null || uberMinutes < MIN_RATE_MINUTES) return null;
  return Math.round(income / (uberMinutes / 60));
}

// 有填外送時間、但還不到 30 分鐘：時薪寫「—」、下面小字說明
export const rateTooShort = (uberMinutes: number) => uberMinutes > 0 && uberMinutes < MIN_RATE_MINUTES;

// 這天有沒有在跑（要算進「本週 N／M 天」的 M）：有回報趟數或有外送上線時間
export const isWorkDay = (d: EarnDay) => d.trips > 0 || d.uber > 0;
// 這天資料完整：外送上線時間和收入都有填
export const isComplete = (d: EarnDay) => d.uber > 0 && d.income != null;
// 有回報趟數、但收入或上線時間沒填（首頁提醒、關懷長頁「收入未填」）
export const needsIncome = (d: EarnDay) => d.trips > 0 && !isComplete(d);

export type WeekEarnings = {
  workDays: number; // M：這週有在跑的天數
  completeDays: number; // N：其中資料完整的天數
  income: number; // 這週外送收入（有填的全部加總）
  extra: number; // 分配到這週的補貼（lib/subsidy.ts）
  rate: number | null; // 本週時薪：（資料完整日子的外送收入＋補貼）÷ 資料完整日子的外送時間；未滿 30 分鐘不算
  rateShort: boolean; // 資料完整日子的外送時間有、但未滿 30 分鐘
  perTrip: number | null; // 本週平均每趟（只算資料完整、而且有趟數的日子）
  missing: string[]; // 收入未填的日子（今天以前，有趟數但收入或上線時間沒填）
};

export function weekEarnings(days: EarnDay[], today: string, extra = 0): WeekEarnings {
  const work = days.filter(isWorkDay);
  const done = work.filter(isComplete);
  const incomeDone = done.reduce((s, d) => s + (d.income ?? 0), 0);
  const uberDone = done.reduce((s, d) => s + d.uber, 0);
  const tripsDone = done.reduce((s, d) => s + d.trips, 0);
  return {
    workDays: work.length,
    completeDays: done.length,
    income: days.reduce((s, d) => s + (d.income ?? 0), 0),
    extra,
    rate: hourlyRate(incomeDone + extra, uberDone),
    rateShort: rateTooShort(uberDone),
    perTrip: tripsDone > 0 ? Math.round(incomeDone / tripsDone) : null,
    missing: days.filter((d) => d.date < today && needsIncome(d)).map((d) => d.date),
  };
}

// $1,234
export const money = (n: number) => `$${n.toLocaleString("en-US")}`;

// 收入欄：去掉逗號、空白、「元」「$」；空白回 null；不是 0 以上的整數回 NaN
export function parseIncome(v: unknown): number | null {
  const s = String(v ?? "").replace(/[,\s元$＄]/g, "");
  if (!s) return null;
  if (!/^\d+$/.test(s)) return NaN;
  return Number(s);
}
