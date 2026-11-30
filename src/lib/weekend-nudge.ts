// 週末還沒回報提醒的時間（2026/11/25）：台北時間週六、週日 20:00～23:59
export function isWeekendNudgeTime(nowMs: number): boolean {
  const t = new Date(nowMs + 8 * 3600_000);
  const wd = t.getUTCDay();
  return (wd === 6 || wd === 0) && t.getUTCHours() >= 20;
}
