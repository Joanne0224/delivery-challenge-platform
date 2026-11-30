-- 時段「非餐期」改名「其他時間」，舊資料一起改（2026/11/23 使用者要求，跟合併到 main 同時執行）
-- 1. reports 和 report_history 要一起改：蓋牌排行榜（standings_at）用「人＋日期＋時段」找最後一筆紀錄，
--    只改一邊的話，同一個時段會變成兩個名字、趟數重複計算。
-- 2. save_report 收到舊名字自動轉成新名字：改名到新版上線之間，舊版網站送來的回報也不會失敗。
-- reports 沒有自動更新 updated_at 的觸發器，members.last_report_at 也不動，所以改名不影響同分排序。

alter table public.reports drop constraint reports_slot_check;

update public.reports set slot = '其他時間' where slot = '非餐期';
update public.report_history set slot = '其他時間' where slot = '非餐期';

alter table public.reports add constraint reports_slot_check check (slot in ('早餐','午餐','晚餐','宵夜','其他時間'));

create or replace function public.save_report(
  p_actor uuid, p_member uuid, p_date date, p_slot text,
  p_trips int, p_income int, p_reason text default null, p_is_test boolean default false
) returns text language plpgsql as $$
declare
  r public.reports%rowtype;
  act text;
  v_slot text := case when p_slot = '非餐期' then '其他時間' else p_slot end;
begin
  select * into r from public.reports
    where member_id = p_member and report_date = p_date and slot = v_slot
    for update;

  if coalesce(p_trips, 0) = 0 then
    if not found then return '沒有變更'; end if;
    delete from public.reports where id = r.id;
    act := '刪除';
    insert into public.report_history (report_id, member_id, report_date, slot, action, old_trips, old_income, actor_id, reason)
      values (r.id, p_member, p_date, v_slot, act, r.trips, r.income, p_actor, p_reason);
  elsif found then
    if r.trips = p_trips and r.income is not distinct from p_income then return '沒有變更'; end if;
    update public.reports set trips = p_trips, income = p_income, updated_at = now(), updated_by = p_actor
      where id = r.id;
    act := '修改';
    insert into public.report_history (report_id, member_id, report_date, slot, action, old_trips, new_trips, old_income, new_income, actor_id, reason)
      values (r.id, p_member, p_date, v_slot, act, r.trips, p_trips, r.income, p_income, p_actor, p_reason);
  else
    insert into public.reports (member_id, report_date, slot, trips, income, updated_by, is_test)
      values (p_member, p_date, v_slot, p_trips, p_income, p_actor, p_is_test)
      returning * into r;
    act := '新增';
    insert into public.report_history (report_id, member_id, report_date, slot, action, new_trips, new_income, actor_id, reason)
      values (r.id, p_member, p_date, v_slot, act, p_trips, p_income, p_actor, p_reason);
  end if;

  -- 趟數有變（新增、刪除、改趟數）才更新同分排序時間；只改收入不影響
  if act <> '修改' or r.trips is distinct from p_trips then
    update public.members set last_report_at = now() where id = p_member;
  end if;
  return act;
end $$;
