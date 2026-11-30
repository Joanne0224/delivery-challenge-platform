-- 外送王累計徽章門檻（2026/11/25 使用者同意放進系統設定）：
-- 起步、穩定、拚勁、狂人、爐火純青、登峰造極，6 個由小到大的正整數趟數，預設 50～1,000。
-- 只新增欄位，不改任何現有資料；只有管理員能在管理頁改（網站伺服器檢查權限，瀏覽器不直接碰資料庫）。
alter table public.settings
  add column if not exists king_badge_thresholds int[] not null default '{50,150,300,500,700,1000}'
    check (
      array_length(king_badge_thresholds, 1) = 6
      and king_badge_thresholds[1] > 0
      and king_badge_thresholds[1] < king_badge_thresholds[2]
      and king_badge_thresholds[2] < king_badge_thresholds[3]
      and king_badge_thresholds[3] < king_badge_thresholds[4]
      and king_badge_thresholds[4] < king_badge_thresholds[5]
      and king_badge_thresholds[5] < king_badge_thresholds[6]
    );
