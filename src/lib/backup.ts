import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "./supabase";
import { taipeiToday } from "./uber-time";
import { withoutTestMembers } from "./demo-accounts";

// 資料備份（2026/11/21）：每週一 Google Apps Script 來抓一份存進管理員的 Google 雲端，管理頁也能立即下載。
// 內容：名單、組別、首次設定、回報（含修改紀錄）、工時、設定、公告（含已讀）、管理紀錄。
// 不含登入紀錄（auth_sessions：裡面是登入用的密碼雜湊，不需要也不該外流）。
// 公告附圖只備份檔案位置，不含圖檔本身。
const TABLES: Record<string, string> = {
  settings: "id",
  groups: "no",
  members: "created_at",
  onboarding: "member_id",
  reports: "id",
  report_history: "id",
  work_hours: "work_date",
  announcements: "created_at",
  announcement_reads: "read_at",
  admin_log: "id",
  data_alerts: "id",
  announcement_recipients: "added_at",
  work_sessions: "id", // 打卡紀錄（2026/11/27）
  extra_income: "id", // 補貼／其他收入（2026/11/27）
};

export async function buildBackup() {
  const all: Record<string, unknown[]> = {};
  for (const [t, orderBy] of Object.entries(TABLES)) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db().from(t).select("*").order(orderBy).range(from, from + 999);
      if (error) throw new Error(`${t}：${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    all[t] = rows;
  }
  const tables = withoutTestMembers(all); // 示範、測試帳號不進備份（2026/11/23）
  const now = new Date();
  return {
    filename: `外送王備份_${taipeiToday(now)}.json`,
    body: {
      app: "外送王比賽系統",
      generated_at: now.toISOString(),
      counts: Object.fromEntries(Object.entries(tables).map(([t, r]) => [t, r.length])),
      tables,
    },
  };
}

// 備份網址的密鑰：BACKUP_SECRET；沒設就用 CRON_SECRET。兩個都沒設時不開放。
export function backupSecretOk(given: string | null): boolean {
  const secret = process.env.BACKUP_SECRET || process.env.CRON_SECRET;
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function backupResponseHeaders(filename: string) {
  return {
    "content-type": "application/json; charset=utf-8",
    "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    "cache-control": "no-store",
  };
}
