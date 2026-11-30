-- 學員備註（例：「待確認全名」——分組上只有暱稱、還沒有全名的人；管理頁可改）（2026/11/20）
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run（在 20261120000001_initial_schema.sql 之後跑）
alter table public.members add column if not exists note text;
