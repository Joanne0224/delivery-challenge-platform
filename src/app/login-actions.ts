"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { createSession, destroySession } from "@/lib/session";
import { displayName, isValidPhone, nameKey, normalizePhone } from "@/lib/normalize";
import { matchLogin, type LoginCandidate } from "@/lib/login-match";
import { getGroups, getOnboarding, groupLabel, MEMBERS_TAG } from "@/lib/data";
import { CLAIM_NOTE, HELP_TEXT, NICK_ONLY_NOTE, SELF_REGISTER_NOTE } from "@/lib/texts";
import { getSettings } from "@/lib/settings";

type Candidate = LoginCandidate & { name: string; group_no: number | null; roles: string[]; phone_bound_at: string | null };

export type LoginState =
  | { step: "input"; phone?: string; name?: string; error?: string }
  | { step: "confirm"; phone: string; name: string; fill: boolean; preview: { name: string; group: string; leader: string | null } };

const SYSTEM_ERROR = `系統暫時連不上，請稍後再試；一直不行的話${HELP_TEXT}。`;

// 名單不到 100 人：整份讀進來比對，比在資料庫組查詢條件安全簡單
async function loadCandidates(): Promise<Candidate[]> {
  const { data, error } = await db()
    .from("members")
    .select("id, name, name_key, aliases, phone, phone_alt, phone_bound_at, left_at, group_no, roles");
  if (error) throw error;
  return data as Candidate[];
}

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const phoneInput = String(form.get("phone") ?? "");
  const nameInput = String(form.get("name") ?? "").trim();
  const back = (error?: string): LoginState => ({ step: "input", phone: phoneInput, name: nameInput, error });
  if (form.get("intent") === "back") return back();

  const phone = normalizePhone(phoneInput);
  if (!isValidPhone(phone)) return back("請輸入 09 開頭的 10 碼手機號碼。");
  if (!nameInput) return back("請輸入姓名。");

  let next: string;
  try {
    const result = matchLogin(await loadCandidates(), phone, nameInput);
    if (result.kind === "error") return back(result.message);
    const m = result.member;

    if (form.get("intent") !== "confirm") {
      const { group, leader } = groupLabel(await getGroups(), m.group_no);
      return { step: "confirm", phone, name: nameInput, fill: result.kind === "fill", preview: { name: m.name, group, leader } };
    }

    // 確認是本人：寫入手機（只在第一次）
    const now = new Date().toISOString();
    if (result.kind === "fill") {
      const { data: updated, error: e } = await db()
        .from("members")
        .update({ phone, phone_self_filled: true, phone_bound_at: now })
        .eq("id", m.id)
        .is("phone", null)
        .select("id");
      if (e?.code === "23505") return back(`這支手機已經被別人綁定了，${HELP_TEXT}。`);
      if (e) throw e;
      if (!updated?.length) return back(`登入失敗，${HELP_TEXT}。`);
    } else if (!m.phone_bound_at) {
      // 第一次登入：用哪支就以哪支為主（另一支留在 phone_alt）
      const patch = result.viaAlt ? { phone, phone_alt: m.phone, phone_bound_at: now } : { phone_bound_at: now };
      const { error: e } = await db().from("members").update(patch).eq("id", m.id);
      if (e) throw e;
    }

    revalidateTag(MEMBERS_TAG); // 補了手機：「找不到自己」清單、組員頁跟著更新
    await createSession(m.id, phone);
    // 直接導到該去的頁面（還沒填首次設定的學員直接去 /setup），不要 /me 再轉一次：
    // 送出後連續兩次轉址，畫面偶爾會卡成空白（2026/11/20 實測）
    if (!m.roles.includes("學員") && m.roles.includes("管理員")) next = "/admin";
    else next = (await getOnboarding(m.id)) ? "/me" : "/setup";
  } catch (e) {
    console.error("登入失敗", e);
    return prev.step === "confirm" ? { ...prev, step: "input", error: SYSTEM_ERROR } : back(SYSTEM_ERROR);
  }
  redirect(next);
}

// ── 「找不到自己？」（2026/11/20 使用者要求）──
// 1) 補全名：分組上只有暱稱的人（備註「待確認全名」）點自己的暱稱，填全名＋手機，寫回原本那筆；
//    舊暱稱留成暱稱可以登入；進管理頁待確認清單，管理員按「是本人」確認。
// 2) 新建一筆：沒填外送報名表的人自行註冊；要管理員在管理頁打開「開放註冊」才能用（預設關閉）。
// 兩種都一樣：手機或全名已經在名單上的人擋下來，請他改用上面的登入。

const PHONE_TAKEN = "這支手機已經在名單上了，請直接用上面的「登入」。";

function checkFullName(input: string) {
  const name = displayName(input.trim());
  const key = nameKey(name);
  return { name, key, ok: /^\p{Script=Han}{2,}$/u.test(key) };
}

export type ClaimState = { memberId?: string; name?: string; phone?: string; error?: string };

export async function claimAction(_prev: ClaimState, form: FormData): Promise<ClaimState> {
  const memberId = String(form.get("member_id") ?? "");
  const phoneInput = String(form.get("phone") ?? "");
  const nameInput = String(form.get("name") ?? "");
  const back = (error: string): ClaimState => ({ memberId, name: nameInput, phone: phoneInput, error });

  if (!memberId) return back("請先點選你的暱稱。");
  const phone = normalizePhone(phoneInput);
  const full = checkFullName(nameInput);
  if (!full.ok) return back("請填中文全名（例：王小明）。");
  if (!isValidPhone(phone)) return back("請輸入 09 開頭的 10 碼手機號碼。");

  try {
    const members = await loadCandidates();
    const me = members.find((m) => m.id === memberId);
    if (!me || me.left_at || me.phone || me.phone_alt) return back(`這個暱稱已經有人補過了，${HELP_TEXT}。`);
    if (members.some((m) => m.phone === phone || m.phone_alt === phone)) return back(PHONE_TAKEN);
    if (members.some((m) => m.id !== memberId && (m.name_key === full.key || m.aliases.includes(full.key)))) {
      return back(`名單上已經有「${full.name}」，請直接用上面的「登入」；手機對不上的話${HELP_TEXT}。`);
    }
    const aliases = Array.from(new Set([...me.aliases, me.name_key].filter((a) => a !== full.key)));
    const { data: updated, error } = await db()
      .from("members")
      .update({
        name: full.name, name_key: full.key, aliases, note: CLAIM_NOTE,
        phone, phone_bound_at: new Date().toISOString(), phone_self_filled: true,
      })
      .eq("id", memberId)
      .eq("note", NICK_ONLY_NOTE)
      .is("phone", null)
      .select("id");
    if (error?.code === "23505") return back("這個全名或手機剛剛已經被用了，請直接用上面的「登入」。");
    if (error) throw error;
    if (!updated?.length) return back(`這個暱稱已經有人補過了，${HELP_TEXT}。`);
    await createSession(memberId, phone);
  } catch (e) {
    console.error("補全名失敗", e);
    return back(SYSTEM_ERROR);
  }
  revalidateTag(MEMBERS_TAG);
  redirect("/setup");
}

export type RegisterState = { name?: string; phone?: string; error?: string };

export async function registerAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  const phoneInput = String(form.get("phone") ?? "");
  const nameInput = String(form.get("name") ?? "");
  const back = (error: string): RegisterState => ({ name: nameInput, phone: phoneInput, error });

  const phone = normalizePhone(phoneInput);
  const full = checkFullName(nameInput);
  if (!full.ok) return back("請填中文全名（例：王小明）。");
  if (!isValidPhone(phone)) return back("請輸入 09 開頭的 10 碼手機號碼。");

  try {
    if (!(await getSettings()).self_register_open) return back(`目前沒有開放註冊，${HELP_TEXT}。`);
    const members = await loadCandidates();
    if (members.some((m) => m.phone === phone || m.phone_alt === phone)) return back(PHONE_TAKEN);
    if (members.some((m) => m.name_key === full.key || m.aliases.includes(full.key))) {
      return back(`名單上已經有「${full.name}」，請直接用上面的「登入」；手機對不上的話${HELP_TEXT}。`);
    }
    const { data, error } = await db()
      .from("members")
      .insert({
        name: full.name, name_key: full.key, phone, phone_bound_at: new Date().toISOString(),
        phone_self_filled: true, group_no: null, note: SELF_REGISTER_NOTE,
      })
      .select("id")
      .single();
    if (error?.code === "23505") return back("這個名字或手機剛剛已經註冊過了，請直接用上面的「登入」。");
    if (error) throw error;
    await createSession(data.id, phone);
  } catch (e) {
    console.error("註冊失敗", e);
    return back(SYSTEM_ERROR);
  }
  revalidateTag(MEMBERS_TAG);
  redirect("/setup");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
