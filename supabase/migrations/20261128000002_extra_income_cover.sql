-- 補貼「補哪兩週」（2026/11/28 使用者要求）：Uber 保障補貼補的是前兩週，算進它補的那兩週，不是入帳那天
-- cover_from＝補的兩週的第一個週一，兩週＝cover_from～cover_from＋13 天；income_date 保留，代表入帳日
-- 可以是空的：空的時候程式當成「入帳那週的前兩週」（src/lib/subsidy.ts），舊的程式照常寫得進來，不用先改舊資料
alter table public.extra_income add column if not exists cover_from date;

alter table public.extra_income drop constraint if exists extra_income_cover_from_monday;
alter table public.extra_income add constraint extra_income_cover_from_monday check (cover_from is null or extract(isodow from cover_from) = 1);
