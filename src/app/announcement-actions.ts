"use server";

import { getCurrentMember } from "@/lib/session";
import { loadMyAnnouncements, markRead } from "@/lib/announcements";

// 學員按某則公告的【我看過了 ✓】（只打開面板不算已讀，2026/11/21）
// 只記這個人是對象的公告，已讀人數才不會被灌（2026/11/23）
export async function markAnnouncementsReadAction(ids: string[]) {
  const me = await getCurrentMember();
  if (!me) return;
  const mine = new Set((await loadMyAnnouncements(me)).map((a) => a.id));
  await markRead(me.id, ids.filter((id) => typeof id === "string" && mine.has(id)).slice(0, 100));
}
