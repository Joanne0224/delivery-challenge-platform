"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { requireMember } from "@/lib/session";
import { getOnboarding, TEAM_TAG } from "@/lib/data";
import { addDays, taipeiToday } from "@/lib/uber-time";

export type SetupState = { error?: string };
export type SetupMode = "prior" | "novice" | "unregistered";

// 首次設定／我的設定：之前註冊過 Uber／我是新手（註冊日、到昨天為止完成幾趟）／我還沒註冊 Uber
export async function saveSetupAction(_prev: SetupState, form: FormData): Promise<SetupState> {
  const me = await requireMember();
  const existing = await getOnboarding(me.id);
  const today = taipeiToday(new Date());
  const yesterday = addDays(today, -1);
  const mode = String(form.get("mode") ?? "") as SetupMode;

  if (mode === "prior") {
    await save(me.id, { prior_uber: true, registered_on: null, start_trips: null, start_as_of: existing?.start_as_of ?? yesterday });
  } else if (mode === "unregistered") {
    await save(me.id, { prior_uber: false, registered_on: null, start_trips: 0, start_as_of: existing?.start_as_of ?? yesterday });
  } else if (mode === "novice") {
    // 起始趟數算到哪天：本來就是新手的沿用原本那天；從別的選項改成新手，就從「昨天」重新算
    const wasNovice = !!existing && !existing.prior_uber && !!existing.registered_on;
    const startAsOf = wasNovice ? existing.start_as_of ?? yesterday : yesterday;

    const registeredOn = String(form.get("registered_on") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(registeredOn)) return { error: "請選 Uber 註冊日。" };
    if (registeredOn > today) return { error: "註冊日不能是還沒到的日期。" };
    if (registeredOn < "2025-01-01") return { error: "註冊日太早了；2025 年以前註冊的請選「之前註冊過 Uber」。" };
    const startTrips = Number(form.get("start_trips"));
    if (!Number.isInteger(startTrips) || startTrips < 0 || startTrips > 1000) return { error: "已完成趟數請填 0 以上的整數。" };
    if (registeredOn > startAsOf && startTrips > 0) {
      return { error: "你是今天才註冊的，到昨天為止應該是 0 趟；今天跑的請用每日回報填。" };
    }
    await save(me.id, { prior_uber: false, registered_on: registeredOn, start_trips: startTrips, start_as_of: startAsOf });
  } else {
    return { error: "請選一個最符合你的狀態。" };
  }

  revalidatePath("/me"); // 新手卡片立刻跟著變
  revalidateTag(TEAM_TAG); // 組員頁的新手進度
  redirect("/me");
}

async function save(memberId: string, row: Record<string, unknown>) {
  const { error } = await db().from("onboarding").upsert({ member_id: memberId, ...row });
  if (error) throw error;
}
