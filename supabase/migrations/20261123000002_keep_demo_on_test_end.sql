-- 測試結束時保留錄影用的示範帳號資料（2026/11/23 使用者要求）
-- 展示新手 0990111001、展示老手 0990111002 的回報和工時不清；其他測試回報、測試工時照舊清掉。
-- 示範帳號是 is_test 帳號，排行榜、組員統計、備份本來就不算它們。
create or replace function public.end_test_mode() returns int language plpgsql as $$
declare
  on_now boolean;
  ids bigint[];
  keep uuid[];
begin
  select test_mode into on_now from public.settings where id for update;
  if not on_now then return -1; end if;

  select coalesce(array_agg(id), '{}') into keep
    from public.members
    where is_test and phone in ('0990111001', '0990111002');

  with del as (
    delete from public.reports where is_test and not (member_id = any(keep)) returning id
  )
  select coalesce(array_agg(id), '{}') into ids from del;

  -- 被刪掉的測試回報，它們的新增／修改紀錄一起刪；正式回報和示範帳號的紀錄都保留
  delete from public.report_history where report_id = any(ids);

  -- 測試期間新填的工時（示範帳號的保留）
  delete from public.work_hours where is_test and not (member_id = any(keep));

  -- 同分排序時間改回「剩下的回報」最後一次異動的時間
  update public.members m
  set last_report_at = (select max(r.updated_at) from public.reports r where r.member_id = m.id)
  where m.last_report_at is distinct from (select max(r.updated_at) from public.reports r where r.member_id = m.id);

  update public.settings set test_mode = false, test_started_at = null where id;
  return coalesce(array_length(ids, 1), 0);
end $$;

revoke execute on function public.end_test_mode() from public, anon, authenticated;
grant execute on function public.end_test_mode() to service_role;
