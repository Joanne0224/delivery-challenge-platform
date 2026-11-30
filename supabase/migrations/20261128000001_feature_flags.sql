-- 功能開關（2026/11/28 使用者要求）：🛵 打卡計工時、💰 補貼，預設都關，只有管理員能在管理頁改
-- 關掉時已經存的打卡和補貼都保留；示範帳號不受開關限制（程式裡判斷，見 src/lib/features.ts）
alter table public.settings
  add column if not exists punch_enabled boolean not null default false,
  add column if not exists extra_enabled boolean not null default false;
