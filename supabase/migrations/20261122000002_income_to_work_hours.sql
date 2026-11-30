-- 外送收入搬到「今天工作時數」卡（2026/11/22 使用者定案）
-- - work_hours 加 income（元，整數、不能負數）：一天填一次，新填的必填（伺服器檢查）；舊的工時紀錄沒填過是 null
-- - 回報趟數不再收收入（reports.income 欄位保留不刪，只是不再寫新的）
-- - 舊回報裡已有的收入，加總後搬到當天的工時（沒有工時那筆就新建一筆，時數 0）
alter table public.work_hours
  add column if not exists income int check (income between 0 and 1000000);

insert into public.work_hours (member_id, work_date, income, is_test)
select member_id, report_date, sum(income)::int, bool_and(is_test)
from public.reports
where income is not null
group by member_id, report_date
on conflict (member_id, work_date) do update
  set income = coalesce(public.work_hours.income, 0) + excluded.income,
      updated_at = now();
