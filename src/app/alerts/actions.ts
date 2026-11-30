"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/supabase";
import { requireMember } from "@/lib/session";
import { can } from "@/lib/permissions";
import { SETTINGS_TAG } from "@/lib/settings";
import { DEFAULT_LIMITS, type AlertLimits } from "@/lib/anomaly";

const STATUSES = ["待處理", "已確認沒問題", "已聯絡"];

// 異常清單：標「已確認沒問題」「已聯絡」，或改回待處理（管理員、大隊長）
export async function setAlertStatusAction(form: FormData) {
  const me = await requireMember();
  if (!can(me, "view_all_details")) throw new Error("沒有權限");
  const id = Number(form.get("id"));
  const status = String(form.get("status") ?? "");
  if (!Number.isInteger(id) || !STATUSES.includes(status)) throw new Error("內容不對");
  const { data: before, error: e } = await db().from("data_alerts").select("status, code, value, work_date, member_id, is_test").eq("id", id).single();
  if (e) throw e;
  if (before.is_test !== me.is_test) throw new Error("沒有權限"); // 示範資料和正式資料分開
  if (before.status === status) return;
  const handled = status === "待處理" ? { handled_by_name: null, handled_at: null } : { handled_by_name: me.name, handled_at: new Date().toISOString() };
  const { error } = await db().from("data_alerts").update({ status, ...handled, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  await db().from("admin_log").insert({ actor_id: me.id, actor_name: me.name, action: "處理異常數字", target_id: before.member_id, detail: { code: before.code, value: before.value, date: before.work_date, status } });
  revalidatePath("/alerts");
}

export type LimitsState = { ok?: string; error?: string };

// 調整門檻（只有管理員）
export async function saveLimitsAction(_prev: LimitsState, form: FormData): Promise<LimitsState> {
  const me = await requireMember();
  if (!can(me, "edit_settings")) return { error: "只有管理員可以調門檻。" };
  const next = { ...DEFAULT_LIMITS };
  for (const k of Object.keys(next) as (keyof AlertLimits)[]) {
    const v = Number(form.get(k));
    if (!Number.isInteger(v) || v <= 0 || v > 100000) return { error: "門檻請填大於 0 的整數。" };
    next[k] = v;
  }
  if (next.rate_low >= next.rate_high) return { error: "時薪下限要比上限低。" };
  const { error } = await db().from("settings").update({ alert_limits: next }).eq("id", true);
  if (error) throw error;
  await db().from("admin_log").insert({ actor_id: me.id, actor_name: me.name, action: "調整異常門檻", detail: next });
  revalidateTag(SETTINGS_TAG);
  revalidatePath("/alerts");
  return { ok: "門檻已更新，之後送出的數字照新門檻檢查。" };
}
