-- 公告：預約發布＋附圖（2026/11/21 使用者要求）
-- 預約發布：publish_at 還沒到，學員看不到；到了就出現（重要公告這時才跳出）。管理頁標示已發布／預約中／已下架。
--   另一種做法是另開一張預約表，是為了避免已開著的舊版網頁提早跳出；外送王一開始就有這個欄位，沒有這個問題，所以用一個欄位就好。
-- 附圖：存在私人空間 announcement-images，一則最多 3 張，學員看到的是固定一段時間的簽名網址（省流量）。
alter table public.announcements
  add column if not exists publish_at timestamptz not null default now(),
  add column if not exists images text[] not null default '{}';

-- 既有的公告：發布時間＝建立時間
update public.announcements set publish_at = created_at where publish_at > created_at;

create index if not exists announcements_publish_idx on public.announcements (publish_at desc) where removed_at is null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcement-images', 'announcement-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
