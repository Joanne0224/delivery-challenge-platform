"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { requireMember } from "@/lib/session";

// 大隊長自己選蓋牌週要不要看最新排名（規格書：預設關閉，有參賽的大隊長也自己決定）；改了記進管理紀錄
export async function toggleLiveWhenFrozenAction() {
  const me = await requireMember();
  if (!me.roles.includes("大隊長")) throw new Error("只有大隊長可以切換");
  const next = !me.view_live_when_frozen;
  const { error } = await db().from("members").update({ view_live_when_frozen: next }).eq("id", me.id);
  if (error) throw error;
  await db()
    .from("admin_log")
    .insert({ actor_id: me.id, actor_name: me.name, action: next ? "蓋牌週看最新排名：開" : "蓋牌週看最新排名：關", target_id: me.id, target_name: me.name, reason: null, detail: null });
  revalidatePath("/leaderboard");
}
