// 公告指定對象（純計算，瀏覽器和伺服器共用，有測試：audience.test.ts；2026/11/23）
// - all＝所有人；其他條件取聯集（符合任何一項就是對象）
// - 入圍者：目前前 N 名，或曾經收到過（掉出去也還看得到）

import { DEMO_LEADER_ID } from "./demo-accounts";

export const AUDIENCE_ROLES = ["外送關懷長", "大隊長"] as const;
export type AudienceRole = (typeof AUDIENCE_ROLES)[number];

export type Audience = { all: boolean; members: string[]; groups: number[]; roles: AudienceRole[]; novice: boolean; finalists: boolean };

export const EVERYONE: Audience = { all: true, members: [], groups: [], roles: [], novice: false, finalists: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 資料庫或表單來的內容一律整理過；看不懂的條件不算，不會因此變成所有人
export function normalizeAudience(raw: unknown): Audience {
  if (!raw || typeof raw !== "object") return { ...EVERYONE, all: false };
  const r = raw as Record<string, unknown>;
  if (r.all === true) return EVERYONE;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    all: false,
    members: [...new Set(arr(r.members).filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, 200),
    groups: [...new Set(arr(r.groups).filter((x): x is number => Number.isInteger(x) && x >= 1 && x <= 8))].sort((a, b) => a - b),
    roles: [...new Set(arr(r.roles).filter((x): x is AudienceRole => AUDIENCE_ROLES.includes(x as AudienceRole)))],
    novice: r.novice === true,
    finalists: r.finalists === true,
  };
}

export const hasTarget = (a: Audience) => a.all || a.members.length > 0 || a.groups.length > 0 || a.roles.length > 0 || a.novice || a.finalists;

export type Viewer = { id: string; group_no: number | null; roles: readonly string[]; novice: boolean; finalist: boolean };

export function inAudience(a: Audience, v: Viewer): boolean {
  return (
    a.all ||
    a.members.includes(v.id) ||
    (v.group_no != null && a.groups.includes(v.group_no)) ||
    (v.id !== DEMO_LEADER_ID && a.roles.some((r) => v.roles.includes(r))) || // 展示關懷長不算真的關懷長
    (a.novice && v.novice) ||
    (a.finalists && v.finalist)
  );
}

// 學員公告卡上的小標籤：說明這則為什麼發給你；給所有人的不顯示
export function audienceTag(a: Audience, v: Viewer, groupName: (no: number) => string): string | null {
  if (a.all) return null;
  if (a.members.includes(v.id)) return "給你";
  if (a.finalists && v.finalist) return "給入圍者";
  if (a.novice && v.novice) return "給新手";
  const role = v.id === DEMO_LEADER_ID ? undefined : a.roles.find((r) => v.roles.includes(r));
  if (role) return `給${role}`;
  if (v.group_no != null && a.groups.includes(v.group_no)) return `給${groupName(v.group_no)}`;
  return null;
}

// 管理頁顯示這則發給誰
export function audienceLabel(a: Audience, groupName: (no: number) => string): string {
  if (a.all) return "所有人";
  const parts: string[] = [];
  if (a.members.length) parts.push(`${a.members.length} 位學員`);
  if (a.groups.length) parts.push(a.groups.map(groupName).join("、"));
  parts.push(...a.roles);
  if (a.novice) parts.push("新手");
  if (a.finalists) parts.push("入圍者");
  return parts.join("、") || "沒有對象";
}

// 目前前 N 名（有趟數才有名次）
export function finalistIds(rows: { member_id: string; rank: number | null }[], n: number): string[] {
  return rows.filter((r) => r.rank != null && r.rank <= n).map((r) => r.member_id);
}

// 管理頁「已讀 N／對象 M」：對象、還沒看的名單
// - 退出的人不算
// - 示範、測試帳號不算統計；只有被「指定」的那一則才算
// - 「所有人」＝有學員身分的人
export type Person = { id: string; name: string; group_no: number | null; roles: readonly string[]; left_at: string | null; is_test: boolean };

export function audienceStats(
  a: Audience,
  people: Person[],
  flags: { novice: ReadonlySet<string>; finalist: ReadonlySet<string> },
  reads: ReadonlySet<string>,
): { read: number; total: number; unread: string[] } {
  const targets = people.filter((p) => {
    if (p.left_at) return false;
    if (a.members.includes(p.id)) return true;
    if (p.is_test) return false;
    if (a.all) return p.roles.includes("學員");
    return inAudience(a, { id: p.id, group_no: p.group_no, roles: p.roles, novice: flags.novice.has(p.id), finalist: flags.finalist.has(p.id) });
  });
  const unread = targets.filter((p) => !reads.has(p.id)).map((p) => p.name);
  return { read: targets.length - unread.length, total: targets.length, unread };
}
