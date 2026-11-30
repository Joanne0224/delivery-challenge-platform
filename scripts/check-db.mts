// 檢查資料庫結構是否齊全（只讀）：npm run check-db
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "../src/lib/supabase-url.ts";
const db = createClient(supabaseUrl(), process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const tables: Record<string, string> = {
  settings: "id, comp_start, comp_end, freeze_at, final_deadline, week_cutoff_hour, week_lock_hour, finalist_count, prize_split, novice_days, novice_target, session_expires_at, reporting_open, self_register_open, daily_hours_target, weekly_hours_target, updated_at",
  groups: "no, name, care_leader_id",
  members: "id, name, name_key, aliases, phone, phone_alt, phone_bound_at, phone_self_filled, phone_confirmed_by, phone_confirmed_at, group_no, roles, competes, prior_uber_hint, left_at, left_reason, last_report_at, is_test, created_at, updated_at, note",
  onboarding: "member_id, prior_uber, registered_on, start_trips, start_as_of, completed_marked_by, completed_marked_at",
  reports: "id, member_id, report_date, slot, trips, income, status, created_at, updated_at, updated_by, is_test",
  report_history: "id, report_id, member_id, report_date, slot, action, old_trips, new_trips, old_income, new_income, actor_id, reason, changed_at",
  auth_sessions: "id, member_id, token_hash, phone_used, expires_at, user_agent, created_at",
  work_hours: "member_id, work_date, uber_minutes, job_minutes, income, is_test, created_at, updated_at",
  admin_log: "id, actor_id, actor_name, action, target_id, target_name, reason, detail, created_at",
};
for (const [t, cols] of Object.entries(tables)) {
  const { count, error } = await db.from(t).select(cols, { count: "exact", head: false }).limit(1);
  console.log(error ? `✗ ${t}：${error.message}` : `✓ ${t}（${count} 列）`);
}
const { data: s } = await db.from("settings").select("*");
console.log("settings 內容：", JSON.stringify(s));
const { data: g } = await db.from("groups").select("no, name").order("no");
console.log("groups：", g?.map((x) => x.name).join("、"));
const st = await db.rpc("standings", { p_start: "2026-11-24", p_end: "2027-01-15" });
console.log(st.error ? `✗ standings 函式：${st.error.message}` : "✓ standings 函式");
// save_report：用不存在的人呼叫、趟數 0 → 只會回「沒有變更」，不寫任何資料
const sr = await db.rpc("save_report", { p_actor: null, p_member: "00000000-0000-0000-0000-000000000000", p_date: "2026-11-24", p_slot: "午餐", p_trips: 0, p_income: null });
console.log(sr.error ? `✗ save_report 函式：${sr.error.message}` : `✓ save_report 函式（${sr.data}）`);
const { data: buckets, error: be } = await db.storage.listBuckets();
console.log(be ? `✗ 截圖空間：${be.message}` : buckets.some((b) => b.id === "screenshots" && !b.public) ? "✓ 截圖空間（私人）" : `✗ 截圖空間：沒有 screenshots（現有：${buckets.map((b) => b.id).join(",")}）`);
// 公開金鑰應該什麼都讀不到
const anon = createClient(supabaseUrl(), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
for (const t of ["members", "reports", "settings", "work_hours"]) {
  const { data, error } = await anon.from(t).select("*").limit(1);
  console.log(error || !data?.length ? `✓ 公開金鑰讀不到 ${t}` : `✗ 公開金鑰讀得到 ${t}！`);
}
const ar = await anon.rpc("standings", { p_start: "2026-11-24", p_end: "2027-01-15" });
console.log(ar.error ? "✓ 公開金鑰不能呼叫 standings" : "✗ 公開金鑰能呼叫 standings！");
