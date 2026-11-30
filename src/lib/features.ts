// 功能開關（2026/11/28 使用者要求）：🛵 打卡計工時、💰 補貼，預設都關，管理員在管理頁開
// - 存在 settings.punch_enabled、settings.extra_enabled；資料表還沒加欄位時一律當成關
// - 示範帳號（is_test）不受開關限制，一直看得到（錄教學影片用）
// - 關掉時已經存的打卡和補貼都保留；每天半夜的自動收工照常跑
export type Features = { punch: boolean; extra: boolean };

export function featuresFor(s: { punch_enabled?: boolean | null; extra_enabled?: boolean | null }, me: { is_test: boolean }): Features {
  return { punch: !!s.punch_enabled || me.is_test, extra: !!s.extra_enabled || me.is_test };
}

// 給所有真實學員看的（組員頁、匯出：只列真實學員，不看示範帳號）
export const featuresForAll = (s: { punch_enabled?: boolean | null; extra_enabled?: boolean | null }): Features => ({ punch: !!s.punch_enabled, extra: !!s.extra_enabled });
