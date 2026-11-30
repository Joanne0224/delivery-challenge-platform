import type { Member } from "./session";

// 權限牌（借鏡 #1）：每個「不是人人都能用」的功能一張牌，由身分決定拿到哪些牌。
// 第一版只用到管理相關的牌；關懷長、大隊長的牌先列好，頁面第二步做。
export type Card =
  | "view_group_details" // 看自己組員的回報與新手進度（外送關懷長）
  | "view_all_details" // 看全部八組（大隊長、管理員）
  | "view_live_ranking_when_frozen" // 蓋牌週看最新排名（管理員；大隊長要自己打開，第二步）
  | "export_excel"
  | "manage_members" // 匯入名單、新增學員、改組別、標記退出、重設手機
  | "confirm_self_filled_phone" // 確認首次補填電話（管理員；關懷長限自己組員，第二步）
  | "edit_settings"
  | "announce"; // 發布、修改、下架公告

const CARDS: Record<Member["roles"][number], Card[]> = {
  學員: [],
  外送關懷長: ["view_group_details", "confirm_self_filled_phone"],
  大隊長: ["view_all_details", "export_excel"],
  管理員: [
    "view_all_details",
    "view_live_ranking_when_frozen",
    "export_excel",
    "manage_members",
    "confirm_self_filled_phone",
    "edit_settings",
    "announce",
  ],
};

export function can(member: Pick<Member, "roles">, card: Card): boolean {
  return member.roles.some((r) => CARDS[r]?.includes(card));
}

export const isAdmin = (m: Pick<Member, "roles">) => m.roles.includes("管理員");
export const isStudent = (m: Pick<Member, "roles">) => m.roles.includes("學員");

// 蓋牌週看即時排行榜：管理員；大隊長要自己打開（view_live_when_frozen）
export function seesLiveWhenFrozen(m: Pick<Member, "roles" | "view_live_when_frozen">): boolean {
  return can(m, "view_live_ranking_when_frozen") || (m.roles.includes("大隊長") && m.view_live_when_frozen);
}

// 頁首「組員」分頁的名字：大隊長、管理員看各組；外送關懷長看自己的組員；其他人沒有這個分頁（2026/11/21）
export function teamNavLabel(m: Pick<Member, "roles">): string | null {
  if (can(m, "view_all_details")) return "各組";
  if (can(m, "view_group_details")) return "我的組員";
  return null;
}
