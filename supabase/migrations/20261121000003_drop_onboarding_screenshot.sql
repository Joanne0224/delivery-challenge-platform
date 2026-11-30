-- 首次設定拿掉「新手獎勵頁截圖」（2026/11/20 使用者決定）：onboarding 不再存這張圖
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run；重複跑也沒關係
-- （截圖空間 screenshots 留著，第二版入圍者截圖要用）
alter table public.onboarding drop column if exists screenshot_path;
