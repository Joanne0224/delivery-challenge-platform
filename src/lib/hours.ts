// 工作時數的小工具（純計算，瀏覽器和伺服器共用，有測試：hours.test.ts）
// 一律用「分鐘」存與算；畫面上分成「時」「分」兩格。

export type DayHours = { uber: number; job: number; income?: number | null }; // 分鐘；income＝外送收入（元，沒填是 null，2026/11/22）

export const dayTotal = (h: DayHours | undefined) => (h ? h.uber + h.job : 0);

// 450 → 「7 小時 30 分」；45 → 「45 分」；480 → 「8 小時」；0 → 「0 小時」
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h && m) return `${m} 分`;
  return m ? `${h} 小時 ${m} 分` : `${h} 小時`;
}

// 小時（可有小數），畫面上「32／40 小時」用：整數就不帶小數，否則留一位
export function hoursLabel(min: number): string {
  const h = Math.round((min / 60) * 10) / 10;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

export const splitMinutes = (min: number) => ({ h: Math.floor(min / 60), m: min % 60 });

// 「時」「分」兩格 → 分鐘；空白當 0；不合理（負數、小數、分超過 59、時超過 24）回 null
export function parseHM(h: unknown, m: unknown): number | null {
  const toInt = (v: unknown) => {
    const s = String(v ?? "").trim();
    if (!s) return 0;
    return /^\d+$/.test(s) ? Number(s) : NaN;
  };
  const hh = toInt(h);
  const mm = toInt(m);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh > 24 || mm > 59) return null;
  const total = hh * 60 + mm;
  return total > 1440 ? null : total;
}
