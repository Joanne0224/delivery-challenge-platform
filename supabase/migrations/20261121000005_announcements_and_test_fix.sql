-- 公告＋測試模式修正（2026/11/20）
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run；重複跑也沒關係

-- ───────────── 公告─────────────
-- 學員：右側「📢 公告」標籤、有新公告出現紅點；置頂的排前面加 📌；標「重要」的登入後自動跳出一次，按「我知道了」就不再跳
-- 管理員：新增、修改、置頂、標記重要、下架（下架不真的刪，已讀紀錄留著）
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  slug text unique, -- 固定用途的公告（例：slogan＝口號那則，首頁小提示點了打開它）
  title text not null,
  body text not null default '', -- 內文；網址會自動變成可以點的連結
  link_url text, -- 另外附一個連結按鈕（選填）
  link_label text,
  pinned boolean not null default false, -- 置頂
  important boolean not null default false, -- 重要：登入後自動跳出一次
  created_by uuid, -- 不設外鍵（只存 id，姓名另存）
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  removed_at timestamptz -- 下架
);
create index if not exists announcements_created_idx on public.announcements (created_at desc) where removed_at is null;

create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, member_id)
);
create index if not exists announcement_reads_member_idx on public.announcement_reads (member_id);

alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;
revoke all on public.announcements, public.announcement_reads from anon, authenticated;
grant all on public.announcements, public.announcement_reads to service_role;

drop trigger if exists announcements_touch on public.announcements;
create trigger announcements_touch before update on public.announcements for each row execute function public.touch_updated_at();

-- 第一則公告：大隊長的口號，置頂
insert into public.announcements (slug, title, body, pinned, important, created_by_name)
values (
  'slogan',
  '每天一趟，越跑越近！',
  '今天跑一趟，今天就有進度。一起加油！',
  true,
  false,
  '大隊長'
)
on conflict (slug) do nothing;

-- ───────────── 測試模式修正：正式回報在測試期間維持正式 ─────────────
-- 結束測試只刪「標記為測試」的回報與它們的修改紀錄；測試期間被改到的正式回報保留（仍是正式資料）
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

  -- 同分排序時間改回「剩下的回報」最後一次異動的時間
  update public.members m
  set last_report_at = (select max(r.updated_at) from public.reports r where r.member_id = m.id)
  where m.last_report_at is distinct from (select max(r.updated_at) from public.reports r where r.member_id = m.id);

  update public.settings set test_mode = false, test_started_at = null where id;
  return coalesce(array_length(ids, 1), 0);
end $$;

revoke execute on function public.end_test_mode() from public, anon, authenticated;
grant execute on function public.end_test_mode() to service_role;
