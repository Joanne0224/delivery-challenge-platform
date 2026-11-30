-- 蓋牌：排行榜「停在蓋牌前那一刻」（2026/11/21 使用者確認）
-- 學員、關懷長在蓋牌週（1/9 起）看到的公開排行榜，是 freeze_at 那一刻的名次；管理員和選擇要看的大隊長照樣看即時名次。
-- 不另存一份快照：回報修改紀錄（report_history）只增不改，每次新增／修改／刪除都有時間，
-- 所以「某個時間點的趟數」可以從紀錄算回來，結果跟當時的 standings() 一樣。
--   - 每個（人、日期、時段）取那個時間點以前最後一筆紀錄：刪除＝不算，其他＝new_trips
--   - 同分排序時間＝那個時間點以前最後一次「趟數有變」的時間（同 save_report 更新 last_report_at 的規則）
create or replace function public.standings_at(p_start date, p_end date, p_at timestamptz)
returns table(member_id uuid, name text, group_no int, total bigint, last_report_at timestamptz, is_test boolean)
language sql stable as $$
  with last_change as (
    select distinct on (h.member_id, h.report_date, h.slot) h.member_id, h.action, h.new_trips
    from public.report_history h
    where h.changed_at <= p_at and h.report_date between p_start and p_end
    order by h.member_id, h.report_date, h.slot, h.changed_at desc, h.id desc
  ), totals as (
    select lc.member_id, sum(lc.new_trips) as total
    from last_change lc
    where lc.action <> '刪除'
    group by lc.member_id
  ), last_at as (
    select h.member_id, max(h.changed_at) as at
    from public.report_history h
    where h.changed_at <= p_at and (h.action <> '修改' or h.old_trips is distinct from h.new_trips)
    group by h.member_id
  )
  select m.id, m.name, m.group_no, coalesce(t.total, 0)::bigint, la.at, m.is_test
  from public.members m
  left join totals t on t.member_id = m.id
  left join last_at la on la.member_id = m.id
  where m.competes and m.left_at is null
$$;

revoke execute on function public.standings_at(date, date, timestamptz) from public, anon, authenticated;
grant execute on function public.standings_at(date, date, timestamptz) to service_role;

-- 大隊長自己選蓋牌週要不要看最新排名，預設不看（規格書「大隊長端」）
alter table public.members add column if not exists view_live_when_frozen boolean not null default false;
