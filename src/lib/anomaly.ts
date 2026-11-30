// 數字太誇張先確認（純計算，瀏覽器和伺服器共用，有測試：anomaly.test.ts；2026/11/23）
// 超過門檻跳確認卡；按【我確定】照樣存，但列進管理頁「異常清單」。門檻放 settings.alert_limits，可以調。
import { formatMinutes } from "./hours";
import { hourlyRate, money } from "./earnings";

export type AlertLimits = { slot_trips: number; day_trips: number; uber_hours: number; total_hours: number; rate_high: number; rate_low: number };
export const DEFAULT_LIMITS: AlertLimits = { slot_trips: 15, day_trips: 40, uber_hours: 14, total_hours: 18, rate_high: 1000, rate_low: 50 };

export function normalizeLimits(raw: unknown): AlertLimits {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_LIMITS };
  for (const k of Object.keys(out) as (keyof AlertLimits)[]) {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
  }
  return out;
}

export type AlertCode = "slot_trips" | "day_trips" | "uber_hours" | "total_hours" | "rate_high" | "rate_low";
export type Flag = { code: AlertCode; slot: string; value: string; question: string; reason: string };

export const ALERT_LABEL: Record<AlertCode, string> = {
  slot_trips: "單一時段趟數",
  day_trips: "單日趟數",
  uber_hours: "外送時間",
  total_hours: "外送＋本業時間",
  rate_high: "時薪偏高",
  rate_low: "時薪偏低",
};

export function checkTrips(slots: { slot: string; trips: number }[], l: AlertLimits): Flag[] {
  const flags: Flag[] = [];
  for (const s of slots) {
    if (s.trips > l.slot_trips) flags.push({ code: "slot_trips", slot: s.slot, value: `${s.trips} 趟`, question: `確定是 ${s.trips} 趟嗎？`, reason: `單一時段超過 ${l.slot_trips} 趟` });
  }
  const total = slots.reduce((sum, s) => sum + s.trips, 0);
  if (total > l.day_trips) flags.push({ code: "day_trips", slot: "", value: `${total} 趟`, question: `確定這天共 ${total} 趟嗎？`, reason: `單日超過 ${l.day_trips} 趟` });
  return flags;
}

// 時薪：上線滿 1 小時才判斷；收入填 0 是正常填法，不跳（2026/11/23 使用者同意）
export function checkHours(h: { uber: number; job: number; income: number | null }, l: AlertLimits): Flag[] {
  const flags: Flag[] = [];
  if (h.uber > l.uber_hours * 60) flags.push({ code: "uber_hours", slot: "", value: formatMinutes(h.uber), question: `確定外送 ${formatMinutes(h.uber)}嗎？`, reason: `外送時間超過 ${l.uber_hours} 小時` });
  const total = h.uber + h.job;
  if (total > l.total_hours * 60) flags.push({ code: "total_hours", slot: "", value: formatMinutes(total), question: `確定這天工作 ${formatMinutes(total)}嗎？`, reason: `外送＋本業超過 ${l.total_hours} 小時` });
  if (h.uber >= 60 && h.income != null && h.income > 0) {
    const rate = hourlyRate(h.income, h.uber)!;
    if (rate > l.rate_high) flags.push({ code: "rate_high", slot: "", value: `${money(rate)}／時`, question: `確定時薪是 ${money(rate)}嗎？`, reason: `時薪超過 ${money(l.rate_high)}` });
    else if (rate < l.rate_low) flags.push({ code: "rate_low", slot: "", value: `${money(rate)}／時`, question: `確定時薪是 ${money(rate)}嗎？`, reason: `時薪低於 ${money(l.rate_low)}` });
  }
  return flags;
}
