// 補貼分配（純計算，瀏覽器和伺服器共用，有測試：subsidy.test.ts；2026/11/28 使用者要求）
// Uber 保障補貼是補「前兩週」少給的基本時薪，所以算進它補的那兩週，不是入帳那天：
// - 每筆補貼有「補哪兩週」：cover_from（第一週的週一）～ cover_from＋13 天；預設入帳日那週的前兩週（11/26 入帳 → 11/9～11/22）
// - 照那兩週各自的外送時間比例分配；分到開跑日前、比賽結束後，或那週沒有外送時間的部分只記金額，不算進任何時薪
// - 每週時薪＝（那週外送收入＋分配到那週的補貼）÷ 那週外送時間（earnings.ts 的 weekEarnings）
// - 入帳日（income_date）保留，代表哪天入帳
import { addDays, dateParts, mondayOf } from "./uber-time";

export type SubsidyRow = { id: number; income_date: string; amount: number; note: string; cover_from: string | null };

// 「補哪兩週？」可以選的範圍：入帳那週的前 8 週起，到上週＋這週為止
const EARLIEST_WEEKS_BACK = 8;

export const defaultCoverFrom = (incomeDate: string) => addDays(mondayOf(incomeDate), -14);
export const coverOf = (r: { income_date: string; cover_from: string | null }) => r.cover_from ?? defaultCoverFrom(r.income_date);
export const coverTo = (from: string) => addDays(from, 13);
export const coverLabel = (from: string) => `${dateParts(from).md}～${dateParts(coverTo(from)).md}`;

export function coverOptions(incomeDate: string): { value: string; label: string }[] {
  const m = mondayOf(incomeDate);
  const out: { value: string; label: string }[] = [];
  for (let back = EARLIEST_WEEKS_BACK; back >= 1; back--) {
    const from = addDays(m, -7 * back);
    out.push({ value: from, label: `${coverLabel(from)}${from === defaultCoverFrom(incomeDate) ? "（入帳前兩週）" : ""}` });
  }
  return out;
}

export function validCover(incomeDate: string, from: string): boolean {
  return coverOptions(incomeDate).some((o) => o.value === from);
}

export type Allocation = {
  id: number;
  amount: number;
  from: string; // 補的第一天（週一）
  to: string; // 補的最後一天（週日）
  weeks: { monday: string; amount: number }[]; // 分到哪幾週、各多少（只有算進時薪的部分）
  unallocated: number; // 只記金額、不算時薪的部分
};

// uberOn：那天的外送時間（分鐘）；counts：那天算不算比賽期間（開跑日前、結束後不算）
export function allocate(r: SubsidyRow, uberOn: (d: string) => number, counts: (d: string) => boolean): Allocation {
  const from = coverOf(r);
  const mondays = [from, addDays(from, 7)];
  const days = (m: string) => Array.from({ length: 7 }, (_, i) => addDays(m, i));
  const total = mondays.reduce((s, m) => s + days(m).reduce((t, d) => t + uberOn(d), 0), 0);
  const counted = mondays.map((m) => days(m).reduce((t, d) => t + (counts(d) ? uberOn(d) : 0), 0));
  const weeks: Allocation["weeks"] = [];
  if (total > 0) {
    // 累計後再四捨五入，兩週都算的時候加起來剛好等於補貼金額
    let cum = 0;
    let given = 0;
    mondays.forEach((m, i) => {
      cum += counted[i];
      const upTo = Math.round((r.amount * cum) / total);
      const amt = upTo - given;
      given = upTo;
      if (amt > 0) weeks.push({ monday: m, amount: amt });
    });
  }
  const allocated = weeks.reduce((s, w) => s + w.amount, 0);
  return { id: r.id, amount: r.amount, from, to: coverTo(from), weeks, unallocated: r.amount - allocated };
}

export type WeekSubsidy = { amount: number; parts: { from: string; to: string; amount: number }[] };

// 每週分到多少補貼（週一 → 金額＋來源），給每週卡片「補貼 $○（補 ○/○～○/○）」用
export function subsidyByWeek(rows: SubsidyRow[], uberOn: (d: string) => number, counts: (d: string) => boolean): Map<string, WeekSubsidy> {
  const out = new Map<string, WeekSubsidy>();
  for (const r of rows) {
    const a = allocate(r, uberOn, counts);
    for (const w of a.weeks) {
      const cur = out.get(w.monday) ?? { amount: 0, parts: [] };
      cur.amount += w.amount;
      cur.parts.push({ from: a.from, to: a.to, amount: w.amount });
      out.set(w.monday, cur);
    }
  }
  return out;
}

// 「補 11/9～11/22」；同一個來源只寫一次
export function partsLabel(parts: WeekSubsidy["parts"]): string {
  return [...new Set(parts.map((p) => `${dateParts(p.from).md}～${dateParts(p.to).md}`))].map((s) => `補 ${s}`).join("、");
}

// 要算分配，得讀到補的那幾週的外送時間：這些補貼最早從哪天開始
export const earliestCover = (rows: SubsidyRow[]) => rows.map(coverOf).sort()[0] ?? null;
