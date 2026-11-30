-- 回報期限（2026/11/22 使用者要求）：Uber 週一 04:00 換週不變，
-- 但上一週的回報和工時可以補填、修改到週一幾點才鎖（預設中午 12:00）。
-- 最後一週照原規則：final_deadline（1/16 12:00）先到就先鎖。
alter table public.settings
  add column if not exists week_lock_hour int not null default 12
    check (week_lock_hour between 0 and 23);
