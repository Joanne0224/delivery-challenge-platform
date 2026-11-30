-- 測試模式（2026/11/20 使用者要求）
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run；重複跑也沒關係
--
-- 「測試開始」：之後所有新的回報都標記為測試（reports.is_test），不分日期都算進外送王累計和排行榜
-- 「測試結束，清除資料，開始使用」：只刪測試期間的回報（與它們的修改紀錄），名單、綁好的手機、首次設定、管理紀錄都保留
-- 忘了按結束：11/24 00:00 自動結束並清掉測試回報（網站在那之後第一次有人開頁或回報時執行）

alter table public.settings add column if not exists test_mode boolean not null default false;
alter table public.settings add column if not exists test_started_at timestamptz;
alter table public.settings add column if not exists test_auto_end_at timestamptz not null default '2026-11-24 00:00+08';

-- 結束測試：一次做完（刪測試回報 → 刪測試期間的修改紀錄 → 重算同分排序時間 → 關閉測試模式）
-- 回傳刪掉幾筆回報；測試模式本來就關著時回傳 -1，什麼都不做
create or replace function public.end_test_mode() returns int language plpgsql as $$
declare
  started timestamptz;
  on_now boolean;
  n int;
begin
  select test_mode, test_started_at into on_now, started from public.settings where id for update;
  if not on_now then return -1; end if;

  with del as (
    delete from public.reports
    where is_test or (started is not null and updated_at >= started)
    returning id
  )
  select count(*) into n from del;

  delete from public.report_history
  where started is not null and changed_at >= started;

  -- 同分排序時間改回「剩下的回報」最後一次異動的時間
  update public.members m
  set last_report_at = (select max(r.updated_at) from public.reports r where r.member_id = m.id)
  where m.last_report_at is distinct from (select max(r.updated_at) from public.reports r where r.member_id = m.id);

  update public.settings set test_mode = false, test_started_at = null where id;
  return n;
end $$;

revoke execute on function public.end_test_mode() from public, anon, authenticated;
grant execute on function public.end_test_mode() to service_role;
