"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/supabase";
import { requireMember, type Member, type Role } from "@/lib/session";
import { can, isAdmin } from "@/lib/permissions";
import { GROUPS_TAG, STANDINGS_TAG, MEMBERS_TAG, TEAM_TAG } from "@/lib/data";
import { displayName, isValidPhone, nameKey, normalizePhone } from "@/lib/normalize";
import { CLAIM_NOTE, END_TEST_PHRASE, SELF_REGISTER_NOTE } from "@/lib/texts";
import { getSettings, SETTINGS_TAG } from "@/lib/settings";
import { broadcastLeaderboardUpdated } from "@/lib/realtime";
import { kingThresholds } from "@/lib/badges";

export type AdminState = { error?: string; ok?: string };

const ROLES: Role[] = ["學員", "外送關懷長", "大隊長", "管理員"];

async function requireManager(): Promise<Member> {
  const me = await requireMember();
  if (!can(me, "manage_members")) throw new Error("沒有權限");
  return me;
}

async function log(actor: Member, action: string, target: { id: string; name: string } | null, reason: string | null, detail?: unknown) {
  const { error } = await db().from("admin_log").insert({
    actor_id: actor.id,
    actor_name: actor.name,
    action,
    target_id: target?.id ?? null,
    target_name: target?.name ?? null,
    reason,
    detail: detail ?? null,
  });
  if (error) throw error;
}

function done(ok: string): AdminState {
  void broadcastLeaderboardUpdated(); // 名單、參加排名有變，排行榜跟著更新
  revalidateTag(STANDINGS_TAG);
  revalidateTag(GROUPS_TAG);
  revalidateTag(MEMBERS_TAG);
  revalidateTag(TEAM_TAG);
  revalidatePath("/admin", "layout");
  return { ok };
}

const reasonOf = (form: FormData) => String(form.get("reason") ?? "").trim();
const groupOf = (form: FormData) => {
  const v = String(form.get("group_no") ?? "");
  return v === "" ? null : Number(v);
};

async function getTarget(id: string) {
  const { data, error } = await db()
    .from("members")
    .select("id, name, name_key, aliases, note, phone, phone_alt, group_no, roles, competes, left_at")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}

// 新增一位學員
export async function addMemberAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireManager();
  const name = displayName(String(form.get("name") ?? ""));
  if (!name) return { error: "請填姓名。" };
  const phoneRaw = String(form.get("phone") ?? "").trim();
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phone && !isValidPhone(phone)) return { error: "手機格式不對（09 開頭 10 碼），不知道可以空白，讓本人第一次登入時補填。" };
  const { data, error } = await db()
    .from("members")
    .insert({ name, name_key: nameKey(name), phone, group_no: groupOf(form), prior_uber_hint: form.get("prior_uber") === "on" })
    .select("id, name")
    .single();
  if (error?.code === "23505") return { error: "名單上已經有同名或同手機的人。" };
  if (error) throw error;
  await log(me, "新增學員", data, reasonOf(form) || null, { phone, group_no: groupOf(form) });
  return done(`已新增 ${name}。`);
}

// 改姓名、備註、組別、身分、暱稱
export async function updateMemberAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireManager();
  const id = String(form.get("id"));
  const before = await getTarget(id);

  const name = displayName(String(form.get("name") ?? ""));
  if (!name) return { error: "姓名不能空白。" };
  const key = nameKey(name);
  const roles = ROLES.filter((r) => form.get(`role_${r}`) === "on");
  if (!roles.length) return { error: "至少要有一個身分。" };
  const aliases = new Set(
    String(form.get("aliases") ?? "")
      .split(/[,，、]+/)
      .map((a) => nameKey(a))
      .filter(Boolean),
  );
  // 改名時舊名字留成暱稱：本人用舊名字也能登入，之後重新匯入名單也不會多出一個人
  if (key !== before.name_key) aliases.add(before.name_key);
  aliases.delete(key);
  const note = String(form.get("note") ?? "").trim() || null;

  const patch = { name, name_key: key, aliases: [...aliases], note, group_no: groupOf(form), roles };
  const { error } = await db().from("members").update(patch).eq("id", id);
  if (error?.code === "23505") return { error: "名單上已經有同名的人。" };
  if (error) throw error;
  await log(me, "修改學員資料", before, reasonOf(form) || null, {
    before: { name: before.name, note: before.note, group_no: before.group_no, roles: before.roles },
    after: { name, note, group_no: patch.group_no, roles },
  });
  return done("已儲存。");
}

// 不參加排名開關（管理員切換）：關掉的人照常回報，只是不上排行榜
export async function toggleCompetesAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireManager();
  const id = String(form.get("id"));
  const before = await getTarget(id);
  const competes = !before.competes;
  const { error } = await db().from("members").update({ competes }).eq("id", id);
  if (error) throw error;
  await log(me, competes ? "恢復參加排名" : "設為不參加排名", before, reasonOf(form) || null);
  return done(competes ? `${before.name} 恢復參加排名。` : `${before.name} 已設為不參加排名。`);
}

// 重設手機（綁錯時用）：清掉手機，讓本人重新登入、重新補填。理由必填。
export async function resetPhoneAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireManager();
  const reason = reasonOf(form);
  if (!reason) return { error: "請填重設的理由。" };
  const id = String(form.get("id"));
  const before = await getTarget(id);
  const newPhoneRaw = String(form.get("new_phone") ?? "").trim();
  const newPhone = newPhoneRaw ? normalizePhone(newPhoneRaw) : null;
  if (newPhone && !isValidPhone(newPhone)) return { error: "新手機格式不對；不知道可以空白，讓本人登入時補填。" };
  const { error } = await db()
    .from("members")
    .update({ phone: newPhone, phone_alt: null, phone_bound_at: null, phone_self_filled: false, phone_confirmed_by: null, phone_confirmed_at: null })
    .eq("id", id);
  if (error?.code === "23505") return { error: "這支手機已經是別人的了。" };
  if (error) throw error;
  await db().from("auth_sessions").delete().eq("member_id", id); // 舊手機登入的全部登出
  await log(me, "重設手機", before, reason, { old_phone: before.phone, old_phone_alt: before.phone_alt, new_phone: newPhone });
  return done(newPhone ? `已改成 ${newPhone}。` : "已清除手機，本人下次登入時補填。");
}

// 確認首次補填的電話是本人
export async function confirmPhoneAction(form: FormData) {
  const me = await requireMember();
  if (!can(me, "confirm_self_filled_phone")) throw new Error("沒有權限");
  const id = String(form.get("id"));
  const before = await getTarget(id);
  const patch: Record<string, unknown> = { phone_confirmed_by: me.name, phone_confirmed_at: new Date().toISOString() };
  if (before.note === SELF_REGISTER_NOTE || before.note === CLAIM_NOTE) patch.note = null; // 自行註冊／補全名的人確認後拿掉「待確認」
  const { error } = await db().from("members").update(patch).eq("id", id);
  if (error) throw error;
  await log(me, "確認補填電話", before, null, { phone: before.phone });
  done("");
}

// 標記退出／取消退出：紀錄留著、不上排行榜、不能登入。理由必填。
export async function setLeftAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireManager();
  const reason = reasonOf(form);
  if (!reason) return { error: "請填理由。" };
  const id = String(form.get("id"));
  const before = await getTarget(id);
  const leaving = !before.left_at;
  const { error } = await db()
    .from("members")
    .update(leaving ? { left_at: new Date().toISOString(), left_reason: reason } : { left_at: null, left_reason: null })
    .eq("id", id);
  if (error) throw error;
  if (leaving) await db().from("auth_sessions").delete().eq("member_id", id);
  await log(me, leaving ? "標記退出" : "取消退出", before, reason);
  return done(leaving ? `已標記 ${before.name} 退出。` : `${before.name} 已恢復。`);
}

// 開放註冊開關（登入頁「新建一筆」自行註冊），預設關閉
export async function toggleSelfRegisterAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  void form;
  const me = await requireMember();
  if (!can(me, "edit_settings")) throw new Error("沒有權限");
  const open = !(await getSettings()).self_register_open;
  const { error } = await db().from("settings").update({ self_register_open: open }).eq("id", true);
  if (error) throw error;
  await log(me, open ? "打開開放註冊" : "關閉開放註冊", null, null);
  revalidateTag(SETTINGS_TAG);
  revalidatePath("/", "layout");
  return { ok: open ? "已開放註冊：登入頁的「找不到自己？」會出現註冊表單。" : "已關閉註冊。" };
}

// 功能開關（2026/11/28）：🛵 打卡計工時、💰 補貼；只有管理員能改，改了清掉設定、組員頁暫存，全站馬上生效
const FEATURE: Record<string, { col: "punch_enabled" | "extra_enabled"; name: string }> = {
  punch: { col: "punch_enabled", name: "🛵 打卡計工時" },
  extra: { col: "extra_enabled", name: "💰 補貼" },
};
export async function toggleFeatureAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireMember();
  if (!isAdmin(me)) return { error: "只有管理員能改功能開關。" };
  const f = FEATURE[String(form.get("id"))];
  if (!f) return { error: "不認得這個開關。" };
  const { data, error: re } = await db().from("settings").select(f.col).single();
  if (re) return { error: "資料表還沒有開關欄位（要先執行 SQL），所以還不能切換；目前兩個功能都是關的。" };
  const on = !(data as Record<string, boolean>)[f.col];
  const { error } = await db().from("settings").update({ [f.col]: on }).eq("id", true);
  if (error) throw error;
  await log(me, `${on ? "打開" : "關閉"}${f.name}`, null, null);
  revalidateTag(SETTINGS_TAG);
  revalidateTag(TEAM_TAG);
  revalidatePath("/", "layout");
  return { ok: on ? `已打開${f.name}，學員重新整理就看得到。` : `已關閉${f.name}，已經存的資料都保留。` };
}

// ── 測試模式（2026/11/20 使用者要求）──
export async function startTestModeAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  void form;
  const me = await requireMember();
  if (!can(me, "edit_settings")) throw new Error("沒有權限");
  const s = await getSettings();
  if (new Date() >= new Date(s.test_auto_end_at)) return { error: "已經過了測試截止時間，不能再開始測試。" };
  if (s.test_mode) return { ok: "測試已經在進行中。" };
  const { error } = await db().from("settings").update({ test_mode: true, test_started_at: new Date().toISOString() }).eq("id", true);
  if (error?.code === "42703" || error?.code === "PGRST204") return { error: "資料庫還沒加上測試模式的欄位，請先在 SQL Editor 跑 20261121000004_test_mode.sql。" };
  if (error) throw error;
  await log(me, "測試開始", null, null);
  revalidateTag(SETTINGS_TAG);
  revalidateTag(STANDINGS_TAG);
  revalidatePath("/", "layout");
  return { ok: "測試開始！之後的回報都會標記為測試。" };
}

export async function endTestModeAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireMember();
  if (!can(me, "edit_settings")) throw new Error("沒有權限");
  if (String(form.get("phrase") ?? "").trim() !== END_TEST_PHRASE) return { error: `請輸入「${END_TEST_PHRASE}」四個字。` };
  const { data, error } = await db().rpc("end_test_mode");
  if (error) throw error;
  if (data === -1) return { ok: "測試模式本來就是關的。" };
  await log(me, "測試結束，清除資料，開始使用", null, null, { deleted_reports: data });
  revalidateTag(SETTINGS_TAG);
  revalidateTag(STANDINGS_TAG);
  revalidatePath("/", "layout");
  return { ok: `已清除 ${data} 筆測試回報，排行榜歸零，正式開始使用！` };
}

// 外送王累計徽章門檻（2026/11/25）：只有管理員；6 個由小到大的正整數；跟原本一樣就不寫資料庫
export async function saveBadgeThresholdsAction(_prev: AdminState, form: FormData): Promise<AdminState> {
  const me = await requireMember();
  if (!can(me, "edit_settings")) throw new Error("沒有權限");
  const raw = Array.from({ length: 6 }, (_, i) => String(form.get(`t${i}`) ?? "").trim());
  const next = raw.map(Number);
  if (raw.some((v) => !/^\d+$/.test(v)) || next.some((n) => n < 1 || n > 100000)) return { error: "每個門檻都要填 1 以上的整數趟數。" };
  if (next.some((n, i) => i > 0 && n <= next[i - 1])) return { error: "門檻要由小到大：後面的要比前面的多。" };
  const before = kingThresholds((await getSettings()).king_badge_thresholds);
  if (before.every((n, i) => n === next[i])) return { ok: "門檻沒有變。" };
  const { error } = await db().from("settings").update({ king_badge_thresholds: next }).eq("id", true);
  if (error) throw error;
  await log(me, "修改徽章門檻", null, null, { before, after: next });
  revalidateTag(SETTINGS_TAG);
  revalidatePath("/", "layout");
  return { ok: `已更新徽章門檻：${next.join("、")} 趟（約 1 分鐘內全站生效）。` };
}
