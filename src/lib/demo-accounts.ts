// 錄影用的示範帳號（2026/11/23）：測試結束時資料保留（見 migration 20261123000002）。
// 它們是 is_test 帳號：排行榜、組員統計、備份、公告已讀人數都不算。之後做戰報也要排除 is_test。
export const KEEP_DEMO_PHONES = ["0990111001", "0990111002"];

export const isKeptDemo = (m: { phone?: string | null; is_test: boolean }) => m.is_test && !!m.phone && KEEP_DEMO_PHONES.includes(m.phone);

// 錄「關懷長頁」用的展示關懷長（2026/11/23）：假組員只綁這個帳號 ID，不看姓名；另外必須是測試帳號。
// 只有「外送關懷長」身分、不屬於任何真實組別；不收指定給關懷長的公告，也不列在管理頁名單和公告對象清單。
export const DEMO_LEADER_ID = "00000000-0000-4000-8000-00000000d3a0";
export const DEMO_GROUP_NO = 0; // 真實組別是 1 起跳，資料庫沒有這一組
export const DEMO_GROUP_NAME = "示範組";

export const isDemoLeader = (m: { id: string; is_test: boolean }) => m.is_test && m.id === DEMO_LEADER_ID;

type Row = Record<string, unknown>;

// 備份不含測試帳號：名單拿掉它們，有 member_id 的資料表也拿掉它們的資料（管理紀錄照留）
export function withoutTestMembers(tables: Record<string, unknown[]>): Record<string, unknown[]> {
  const members = (tables.members ?? []) as Row[];
  const testIds = new Set(members.filter((m) => m.is_test).map((m) => m.id));
  const out: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(tables)) {
    if (name === "members") out[name] = members.filter((m) => !m.is_test);
    else if (name === "admin_log") out[name] = rows;
    else out[name] = (rows as Row[]).filter((r) => !testIds.has(r.member_id));
  }
  return out;
}
