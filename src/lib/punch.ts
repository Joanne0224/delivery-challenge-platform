// 打卡計工時（純計算，瀏覽器和伺服器共用，有測試：punch.test.ts；2026/11/27 使用者要求）
// - 🛵 開始外送 → 🏁 收工 是一段；一天可以打很多段，各段加總進工作卡的「外送時間」
// - 跨過午夜的那一段算在開始那一天
// - 開始那天的隔天 04:00 還沒收工 → 自動停在 04:00，標「⚠️ 忘了收工？請確認」
// - 計時超過 12 小時跳提醒
// - 分鐘數四捨五入（資料庫的 session_minutes 用同一個算法）

const TZ = 8 * 3600_000;
export const REMIND_AFTER_MS = 12 * 3600_000;

export type PunchSession = { id: number; work_date: string; started_at: string; ended_at: string | null; auto_closed: boolean };

export const sessionMinutes = (startMs: number, endMs: number) => Math.max(0, Math.round((endMs - startMs) / 60_000));

// 自動收工時間：work_date 隔天 04:00（台灣時間）
export const sessionCap = (workDate: string) => Date.parse(workDate + "T00:00:00Z") + 86400_000 + 4 * 3600_000 - TZ;

// 台灣時間的日期、時:分
export const taipeiDate = (ms: number) => new Date(ms + TZ).toISOString().slice(0, 10);
export const taipeiHM = (ms: number) => new Date(ms + TZ).toISOString().slice(11, 16);

// 計時中的時間：1:23（超過一天也照小時寫）
export function elapsedClock(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

// 已結束各段加總（分鐘）
export function closedMinutes(list: PunchSession[], date: string): number {
  return list.filter((s) => s.work_date === date && s.ended_at).reduce((t, s) => t + sessionMinutes(Date.parse(s.started_at), Date.parse(s.ended_at!)), 0);
}

// 外送時間跟打卡加總不一樣＝學員手動改過（這天有打卡才標「手動」）
export function isManual(list: PunchSession[], date: string, uberMinutes: number | undefined): boolean {
  const mine = list.filter((s) => s.work_date === date && s.ended_at);
  return mine.length > 0 && closedMinutes(list, date) !== (uberMinutes ?? 0);
}

// 時段重疊（2026/11/28）：[start, end) 跟其他段有交集；還在計時的那段算到 now
export function overlapsAny(start: number, end: number, others: { started_at: string; ended_at: string | null }[], nowMs: number): boolean {
  return others.some((o) => {
    const s = Date.parse(o.started_at);
    const e = o.ended_at ? Date.parse(o.ended_at) : nowMs;
    return start < e && end > s;
  });
}

// 修改一段：「HH:MM」開始、結束（結束比開始早＝隔天）；結束不能超過隔天 04:00、不能是未來
export type EditCheck = { ok: true; start: number; end: number } | { ok: false; reason: string };
export function parseSessionEdit(workDate: string, start: string, end: string, nowMs: number): EditCheck {
  const hm = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!hm.test(start) || !hm.test(end)) return { ok: false, reason: "時間格式不對，請重新選一次。" };
  const at = (date: string, t: string) => Date.parse(`${date}T${t}:00Z`) - TZ;
  const s = at(workDate, start);
  let e = at(workDate, end);
  if (e <= s) e += 86400_000; // 收工在隔天
  if (e - s < 60_000) return { ok: false, reason: "收工要比開始晚。" };
  if (e > sessionCap(workDate)) return { ok: false, reason: "跨過午夜的那段最晚只能到隔天 04:00。" };
  if (e > nowMs) return { ok: false, reason: "收工時間還沒到喔，不能填未來的時間。" };
  return { ok: true, start: s, end: e };
}
