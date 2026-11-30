-- 今天工作時數（2026/11/21 使用者要求，活動目的之一）
-- 一人一天一筆：🛵 外送上線時間（照抄 Uber App 的上線時間）＋ 💼 本業時間，都存分鐘。
-- 目標每天 8 小時、每週 40 小時（放 settings，規則變了改一格就好）；只當個人目標，不排名。
-- 測試模式中新填的標 is_test，測試結束時跟測試回報一起清掉；測試期間改到的正式紀錄維持正式（同回報）。
create table if not exists public.work_hours (
  member_id uuid not null references public.members(id) on delete cascade,
  work_date date not null,
  uber_minutes int not null default 0 check (uber_minutes between 0 and 1440),
  job_minutes int not null default 0 check (job_minutes between 0 and 1440),
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (member_id, work_date),
  check (uber_minutes + job_minutes <= 1440)
);
create index if not exists work_hours_date_idx on public.work_hours (work_date);

-- 同其他資料表：全開 RLS、不設 policy，瀏覽器碰不到，只有伺服器（secret key）能讀寫
alter table public.work_hours enable row level security;
grant all on public.work_hours to service_role;

alter table public.settings
  add column if not exists daily_hours_target int not null default 8,
  add column if not exists weekly_hours_target int not null default 40;

-- 測試結束：多清掉測試期間新填的工時
create or replace function public.end_test_mode() returns int language plpgsql as $$
declare
  on_now boolean;
  ids bigint[];
begin
  select test_mode into on_now from public.settings where id for update;
  if not on_now then return -1; end if;

  with del as (
    delete from public.reports where is_test returning id
  )
  select coalesce(array_agg(id), '{}') into ids from del;

  -- 被刪掉的測試回報，它們的新增／修改紀錄一起刪；正式回報的紀錄都保留
  delete from public.report_history where report_id = any(ids);

  -- 測試期間新填的工時
  delete from public.work_hours where is_test;

  -- 同分排序時間改回「剩下的回報」最後一次異動的時間
  update public.members m
  set last_report_at = (select max(r.updated_at) from public.reports r where r.member_id = m.id)
  where m.last_report_at is distinct from (select max(r.updated_at) from public.reports r where r.member_id = m.id);

  update public.settings set test_mode = false, test_started_at = null where id;
  return coalesce(array_length(ids, 1), 0);
end $$;

revoke execute on function public.end_test_mode() from public, anon, authenticated;
grant execute on function public.end_test_mode() to service_role;
