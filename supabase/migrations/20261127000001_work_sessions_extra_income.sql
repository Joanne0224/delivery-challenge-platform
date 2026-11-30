-- 打卡計工時、補貼／其他收入（2026/11/27 使用者要求）；只新增，舊版網站照常運作
--
-- 1. work_sessions：🛵 開始外送／🏁 收工 的每一段
--    - 一天可以打很多段；跨過午夜的那一段算在開始那一天（work_date＝開始時的台灣日期）
--    - 同一個人同時只能有一段在計時（ended_at 是 null）
--    - 開始那天的隔天 04:00 還沒收工 → 自動停在 04:00，標 auto_closed（畫面「⚠️ 忘了收工？請確認」），學員改過就拿掉
--    - 每段結束時，那段的分鐘數加進當天 work_hours.uber_minutes（工作卡的「外送時間」）；工作卡仍可手動改
-- 2. extra_income：補貼／其他收入（預設備註「Uber 保障補貼」），不算趟數、不排名；算進每週時薪和開跑至今平均時薪
-- 3. submit_receipts.kind 多 punch、extra（防重複送出）

create table if not exists public.work_sessions (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  work_date date not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  auto_closed boolean not null default false,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at)
);
create unique index if not exists work_sessions_one_open on public.work_sessions (member_id) where ended_at is null;
create index if not exists work_sessions_member_date_idx on public.work_sessions (member_id, work_date);

create table if not exists public.extra_income (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  income_date date not null,
  amount int not null check (amount between 1 and 1000000),
  note text not null default 'Uber 保障補貼' check (char_length(note) between 1 and 40),
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists extra_income_member_date_idx on public.extra_income (member_id, income_date);
create index if not exists extra_income_date_idx on public.extra_income (income_date);

-- 同其他資料表：全開 RLS、不設 policy，瀏覽器碰不到，只有伺服器（secret key）能讀寫
alter table public.work_sessions enable row level security;
alter table public.extra_income enable row level security;
revoke all on public.work_sessions, public.extra_income from anon, authenticated;
grant all on public.work_sessions, public.extra_income to service_role;

alter table public.submit_receipts drop constraint if exists submit_receipts_kind_check;
alter table public.submit_receipts add constraint submit_receipts_kind_check check (kind in ('report', 'hours', 'punch', 'extra'));

-- 一段的分鐘數（四捨五入到分鐘；程式裡 lib/punch.ts 用同一個算法）
create or replace function public.session_minutes(p_start timestamptz, p_end timestamptz) returns int
language sql immutable as $$
  select greatest(0, round(extract(epoch from (p_end - p_start)) / 60))::int
$$;

-- 自動收工時間：開始那天的隔天 04:00（台灣時間）
create or replace function public.session_cap(p_date date) returns timestamptz
language sql immutable as $$
  select ((p_date + 1)::timestamp + interval '4 hours') at time zone 'Asia/Taipei'
$$;

-- 外送時間加減 N 分鐘（一次完成，不會跟工作卡同時改到打架）；沒有那天的工作卡就新建一筆（收入留空，等學員填）
-- 外送時間不會變負的，也不會讓那天超過 24 小時
create or replace function public.add_uber_minutes(p_member uuid, p_date date, p_delta int, p_is_test boolean) returns int
language sql as $$
  insert into public.work_hours (member_id, work_date, uber_minutes, job_minutes, income, is_test)
  values (p_member, p_date, greatest(0, least(1440, p_delta)), 0, null, p_is_test)
  on conflict (member_id, work_date) do update
    set uber_minutes = greatest(0, least(1440 - public.work_hours.job_minutes, public.work_hours.uber_minutes + p_delta)),
        updated_at = now()
  returning uber_minutes
$$;

-- 收工：停掉這個人正在計時的那一段。超過自動收工時間就停在那個時間並標 auto_closed。
-- 回傳 { id, work_date, minutes, auto_closed }；沒有在計時就回 null
create or replace function public.stop_work_session(p_member uuid, p_at timestamptz) returns jsonb
language plpgsql as $$
declare
  s public.work_sessions;
  cap timestamptz;
  fin timestamptz;
  mins int;
begin
  select * into s from public.work_sessions where member_id = p_member and ended_at is null for update;
  if not found then return null; end if;
  cap := public.session_cap(s.work_date);
  fin := least(p_at, cap);
  if fin <= s.started_at then fin := s.started_at + interval '1 second'; end if;
  mins := public.session_minutes(s.started_at, fin);
  update public.work_sessions set ended_at = fin, auto_closed = (p_at >= cap), updated_at = now() where id = s.id;
  if mins > 0 then perform public.add_uber_minutes(p_member, s.work_date, mins, s.is_test); end if;
  return jsonb_build_object('id', s.id, 'work_date', s.work_date, 'minutes', mins, 'auto_closed', p_at >= cap);
end $$;

-- 忘了收工的自動停在隔天 04:00：打開首頁、按打卡、每日保險時呼叫；p_member 是 null 就檢查全部人
create or replace function public.close_stale_sessions(p_member uuid, p_now timestamptz) returns int
language plpgsql as $$
declare
  s record;
  n int := 0;
begin
  for s in
    select member_id from public.work_sessions
    where ended_at is null and (p_member is null or member_id = p_member) and p_now >= public.session_cap(work_date)
  loop
    perform public.stop_work_session(s.member_id, p_now);
    n := n + 1;
  end loop;
  return n;
end $$;

-- 修改一段的開始、結束時間（學員確認「忘了收工」那段、或改錯的）：新舊分鐘數的差加減到外送時間，拿掉 ⚠️
create or replace function public.edit_work_session(p_member uuid, p_id bigint, p_start timestamptz, p_end timestamptz) returns jsonb
language plpgsql as $$
declare
  s public.work_sessions;
  old_m int;
  new_m int;
begin
  select * into s from public.work_sessions where id = p_id and member_id = p_member for update;
  if not found or s.ended_at is null then return null; end if;
  old_m := public.session_minutes(s.started_at, s.ended_at);
  new_m := public.session_minutes(p_start, p_end);
  update public.work_sessions set started_at = p_start, ended_at = p_end, auto_closed = false, updated_at = now() where id = s.id;
  if new_m <> old_m then perform public.add_uber_minutes(p_member, s.work_date, new_m - old_m, s.is_test); end if;
  return jsonb_build_object('id', s.id, 'work_date', s.work_date, 'minutes', new_m, 'delta', new_m - old_m);
end $$;

-- 刪掉一段（按錯了）：已結束的把分鐘數從外送時間扣回來；還在計時的直接刪
create or replace function public.delete_work_session(p_member uuid, p_id bigint) returns jsonb
language plpgsql as $$
declare
  s public.work_sessions;
  m int := 0;
begin
  select * into s from public.work_sessions where id = p_id and member_id = p_member for update;
  if not found then return null; end if;
  if s.ended_at is not null then m := public.session_minutes(s.started_at, s.ended_at); end if;
  delete from public.work_sessions where id = s.id;
  if m > 0 then perform public.add_uber_minutes(p_member, s.work_date, -m, s.is_test); end if;
  return jsonb_build_object('id', s.id, 'work_date', s.work_date, 'minutes', m);
end $$;

revoke execute on function public.add_uber_minutes(uuid, date, int, boolean) from public, anon, authenticated;
revoke execute on function public.stop_work_session(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.close_stale_sessions(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.edit_work_session(uuid, bigint, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.delete_work_session(uuid, bigint) from public, anon, authenticated;
grant execute on function public.add_uber_minutes(uuid, date, int, boolean) to service_role;
grant execute on function public.stop_work_session(uuid, timestamptz) to service_role;
grant execute on function public.close_stale_sessions(uuid, timestamptz) to service_role;
grant execute on function public.edit_work_session(uuid, bigint, timestamptz, timestamptz) to service_role;
grant execute on function public.delete_work_session(uuid, bigint) to service_role;
