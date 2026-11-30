-- 授權網站伺服器（service_role，用 secret key 連線）讀寫資料表（2026/11/20）
-- 新的 Supabase 專案不再自動授權 public 的資料表，伺服器會出現 permission denied。
-- 瀏覽器用的公開金鑰（anon）仍然什麼都讀不到。
-- 套用方式：Supabase 後台 › SQL Editor › 貼上整份 › Run；重複跑也沒關係。

-- 第 2 個 SQL 的內容（已跑過也沒關係）
alter table public.members add column if not exists note text;

-- 登入頁「新建一筆」自行註冊的開關，預設關閉，由管理員在管理頁打開（2026/11/20）
alter table public.settings add column if not exists self_register_open boolean not null default false;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- 之後新增的資料表、函式也自動授權給伺服器
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
