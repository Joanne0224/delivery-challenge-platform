-- 訊號不好不丟資料、數字太誇張先確認（2026/11/23 使用者要求，優化第 1、2 項）；只新增，舊版網站照常運作
-- submit_receipts：每次送出的唯一編號，重送時不會重複記
-- data_alerts：按了【我確定】的異常數字，管理員、大隊長在「異常清單」處理
-- settings.alert_limits：異常門檻，可以調
alter table public.settings
  add column if not exists alert_limits jsonb not null
  default '{"slot_trips":15,"day_trips":40,"uber_hours":14,"total_hours":18,"rate_high":1000,"rate_low":50}'::jsonb;

create table if not exists public.submit_receipts (
  request_id uuid primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('report', 'hours')),
  result jsonb,
  created_at timestamptz not null default now()
);
create index if not exists submit_receipts_created_idx on public.submit_receipts (created_at);

create table if not exists public.data_alerts (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  work_date date not null,
  slot text not null default '',
  code text not null check (code in ('slot_trips', 'day_trips', 'uber_hours', 'total_hours', 'rate_high', 'rate_low')),
  value text not null,
  status text not null default '待處理' check (status in ('待處理', '已確認沒問題', '已聯絡')),
  handled_by_name text,
  handled_at timestamptz,
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, work_date, slot, code)
);
create index if not exists data_alerts_status_idx on public.data_alerts (status, work_date desc);

alter table public.submit_receipts enable row level security;
alter table public.data_alerts enable row level security;
revoke all on public.submit_receipts, public.data_alerts from anon, authenticated;
grant all on public.submit_receipts, public.data_alerts to service_role;
