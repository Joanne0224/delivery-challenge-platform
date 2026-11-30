-- 公告指定對象（2026/11/23 使用者要求）
-- audience：{ all, members, groups, roles, novice, finalists }；all=true 是所有人（舊公告的預設），其餘取聯集
-- announcement_recipients：入圍者公告「曾經收到的人」，掉出前 15 名也還看得到
-- 只新增欄位和資料表，舊版網站照常運作
alter table public.announcements
  add column if not exists audience jsonb not null default '{"all": true}'::jsonb;

create table if not exists public.announcement_recipients (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (announcement_id, member_id)
);
create index if not exists announcement_recipients_member_idx on public.announcement_recipients (member_id);

alter table public.announcement_recipients enable row level security;
revoke all on public.announcement_recipients from anon, authenticated;
grant all on public.announcement_recipients to service_role;
