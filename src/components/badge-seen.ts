"use client";

import { createContext, useContext } from "react";
import { seenKey } from "@/lib/badges";

// 「這支手機看過哪些徽章」記在 localStorage（一人一份，不寫資料庫；換手機可能會再跳一次）
export function readSeen(memberId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey(memberId)) ?? "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
export function markBadgesSeen(memberId: string | null, ids: string[]) {
  if (!memberId || !ids.length) return;
  try {
    localStorage.setItem(seenKey(memberId), JSON.stringify([...new Set([...readSeen(memberId), ...ids])]));
  } catch {}
}

// 首頁裡「現在是誰」：送出後的慶祝卡顯示新徽章時，順便記成看過，之後不會再補跳一次
export const BadgeOwner = createContext<string | null>(null);
export const useBadgeOwner = () => useContext(BadgeOwner);

