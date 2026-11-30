-- 外送王比賽系統：第一版資料表（2026/11/20）
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run（只要跑一次）
--
-- 權限做法：所有資料表開 RLS 且不設 policy，瀏覽器的公開金鑰什麼都讀不到；
-- 網站伺服器用 secret key 讀寫，並在程式裡檢查「你是誰、能不能看」。

-- ───────────── 比賽設定（一列）─────────────
create table public.settings (
  id boolean primary key default true check (id),
  comp_start date not null default '2026-11-24',               -- 外送王起算日
  comp_end date not null default '2027-01-15',                 -- 比賽最後一天
  freeze_at timestamptz not null default '2027-01-09 00:00+08', -- 蓋牌開始
  final_deadline timestamptz not null default '2027-01-16 12:00+08', -- 回報與截圖最後截止
  week_cutoff_hour int not null default 4,                     -- Uber 週一幾點換週
  finalist_count int not null default 15,                      -- 入圍名額
  prize_split int[] not null default '{40,25,20,10,5}',        -- 獎金池比例（%）
  novice_days int not null default 20,                         -- 新手天數
  novice_target int not null default 80,                       -- 新手趟數
  session_expires_at timestamptz not null default '2027-02-28 23:59+08', -- 登入有效到
  reporting_open boolean not null default true,                -- 緊急關閉回報用
  updated_at timestamptz not null default now()
);
insert into public.settings default values;

-- ───────────── 組別 ─────────────
create table public.groups (
  no int primary key check (no between 1 and 20),
  name text not null,
  care_leader_id uuid                                          -- 外送關懷長（下面建完 members 再補外鍵）
);

-- ───────────── 學員（每人一列）─────────────
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,                                          -- 全名（排行榜顯示）
  name_key text not null unique,                               -- 比對用：去空白、去英文名、異體字統一
  aliases text[] not null default '{}',                        -- 暱稱也能登入（例：Amy、阿華）
  phone text unique check (phone ~ '^09[0-9]{8}$'),            -- 主要手機（登入用）
  phone_alt text unique check (phone_alt ~ '^09[0-9]{8}$'),    -- 兩份資料電話不同時的另一支
  phone_bound_at timestamptz,                                  -- 第一次登入的時間（之後手機鎖住）
  phone_self_filled boolean not null default false,            -- 手機是第一次登入時自己補填的
  phone_confirmed_by text,                                     -- 誰確認補填的是本人（姓名）
  phone_confirmed_at timestamptz,
  group_no int references public.groups(no),                   -- null＝待分組
  roles text[] not null default '{學員}'
    check (roles <@ array['學員','外送關懷長','大隊長','管理員']::text[]),
  competes boolean not null default true,                      -- 參加外送王排名
  prior_uber_hint boolean not null default false,              -- 「分組」分頁藍字＝之前註冊過（首次設定的預設值）
  left_at timestamptz,                                         -- 退出：紀錄留著、不上排行榜
  left_reason text,
  last_report_at timestamptz,                                  -- 最後一次新增／修改／刪除趟數的伺服器時間（同分排序用）
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index members_phone_alt_idx on public.members (phone_alt);

alter table public.groups
  add constraint groups_care_leader_fk foreign key (care_leader_id) references public.members(id) on delete set null;

-- ───────────── 新手設定（每人一列）─────────────
create table public.onboarding (
  member_id uuid primary key references public.members(id) on delete cascade,
  prior_uber boolean not null default false,                   -- 之前註冊過 Uber：跳過下面三項、不顯示新手卡片
  registered_on date,                                          -- Uber 註冊日（還沒註冊時為 null）
  start_trips int check (start_trips between 0 and 1000),      -- 到昨天為止已完成趟數
  start_as_of date,                                            -- 起始趟數算到哪一天（＝首次設定前一天）
  screenshot_path text,                                        -- 新手獎勵頁截圖（私人空間 screenshots/ 裡的路徑）
  completed_marked_by text,                                    -- 關懷長標記已完成 80 趟（第二步）
  completed_marked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────── 每日回報 ─────────────
create table public.reports (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  report_date date not null,
  slot text not null check (slot in ('早餐','午餐','晚餐','宵夜','非餐期')),
  trips int not null check (trips between 1 and 200),
  income int check (income between 0 and 1000000),             -- 選填
  status text not null default '暫定' check (status in ('暫定','確認')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,                                             -- 誰改的（本人或管理員）
  is_test boolean not null default false,
  unique (member_id, report_date, slot)                        -- 同一天同一時段只有一筆
);
create index reports_date_idx on public.reports (report_date);

-- ───────────── 回報修改紀錄（只增不改）─────────────
create table public.report_history (
  id bigint generated always as identity primary key,
  report_id bigint,
  member_id uuid not null,
  report_date date not null,
  slot text not null,
  action text not null check (action in ('新增','修改','刪除')),
  old_trips int, new_trips int,
  old_income int, new_income int,
  actor_id uuid,
  reason text,                                                 -- 管理員代改時必填
  changed_at timestamptz not null default now()
);
create index report_history_member_idx on public.report_history (member_id, changed_at);

-- ───────────── 登入 ─────────────
create table public.auth_sessions (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  token_hash text not null unique,                             -- 只存雜湊，不存原本的憑證
  phone_used text,
  expires_at timestamptz not null,
  user_agent text,
  created_at timestamptz not null default now()
);

-- ───────────── 管理紀錄：重設手機、改組別、標記退出、確認補填電話等（理由必填的動作）─────────────
create table public.admin_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_name text not null,
  action text not null,
  target_id uuid,
  target_name text,
  reason text,
  detail jsonb,
  created_at timestamptz not null default now()
);

-- ───────────── updated_at 自動更新 ─────────────
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger members_touch before update on public.members for each row execute function public.touch_updated_at();
create trigger onboarding_touch before update on public.onboarding for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- ───────────── 回報寫入：新增／修改／刪除＋記錄＋同分時間，一次完成 ─────────────
-- p_trips 為 null 或 0 時刪除該時段的回報。回傳 '新增'、'修改'、'刪除' 或 '沒有變更'。
create function public.save_report(
  p_actor uuid, p_member uuid, p_date date, p_slot text,
  p_trips int, p_income int, p_reason text default null, p_is_test boolean default false
) returns text language plpgsql as $$
declare
  r public.reports%rowtype;
  act text;
begin
  select * into r from public.reports
    where member_id = p_member and report_date = p_date and slot = p_slot
    for update;

  if coalesce(p_trips, 0) = 0 then
    if not found then return '沒有變更'; end if;
    delete from public.reports where id = r.id;
    act := '刪除';
    insert into public.report_history (report_id, member_id, report_date, slot, action, old_trips, old_income, actor_id, reason)
      values (r.id, p_member, p_date, p_slot, act, r.trips, r.income, p_actor, p_reason);
  elsif found then
    if r.trips = p_trips and r.income is not distinct from p_income then return '沒有變更'; end if;
    update public.reports set trips = p_trips, income = p_income, updated_at = now(), updated_by = p_actor
      where id = r.id;
    act := '修改';
    insert into public.report_history (report_id, member_id, report_date, slot, action, old_trips, new_trips, old_income, new_income, actor_id, reason)
      values (r.id, p_member, p_date, p_slot, act, r.trips, p_trips, r.income, p_income, p_actor, p_reason);
  else
    insert into public.reports (member_id, report_date, slot, trips, income, updated_by, is_test)
      values (p_member, p_date, p_slot, p_trips, p_income, p_actor, p_is_test)
      returning * into r;
    act := '新增';
    insert into public.report_history (report_id, member_id, report_date, slot, action, new_trips, new_income, actor_id, reason)
      values (r.id, p_member, p_date, p_slot, act, p_trips, p_income, p_actor, p_reason);
  end if;

  -- 趟數有變（新增、刪除、改趟數）才更新同分排序時間；只改收入不影響
  if act <> '修改' or r.trips is distinct from p_trips then
    update public.members set last_report_at = now() where id = p_member;
  end if;
  return act;
end $$;

-- ───────────── 排行榜：每人在期間內的總趟數 ─────────────
create function public.standings(p_start date, p_end date)
returns table (member_id uuid, name text, group_no int, total bigint, last_report_at timestamptz, is_test boolean)
language sql stable as $$
  select m.id, m.name, m.group_no, coalesce(sum(r.trips), 0) as total, m.last_report_at, m.is_test
  from public.members m
  left join public.reports r
    on r.member_id = m.id and r.report_date between p_start and p_end
  where m.competes and m.left_at is null
  group by m.id
$$;

-- ───────────── 權限：全部上鎖 ─────────────
alter table public.settings enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.onboarding enable row level security;
alter table public.reports enable row level security;
alter table public.report_history enable row level security;
alter table public.auth_sessions enable row level security;
alter table public.admin_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on function public.save_report(uuid, uuid, date, text, int, int, text, boolean) to service_role;
grant execute on function public.standings(date, date) to service_role;

-- ───────────── 截圖私人空間 ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ───────────── 組別 ─────────────
insert into public.groups (no, name) values
  (1, '第一組'), (2, '第二組'), (3, '第三組'), (4, '第四組'),
  (5, '第五組'), (6, '第六組'), (7, '第七組'), (8, '第八組');
