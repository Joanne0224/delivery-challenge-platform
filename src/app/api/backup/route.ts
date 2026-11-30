import { NextResponse } from "next/server";
import { backupResponseHeaders, backupSecretOk, buildBackup } from "@/lib/backup";
import { db } from "@/lib/supabase";

// 每週自動備份用的網址（Google Apps Script 每週一凌晨來抓，見 docs/每週備份到Google雲端.md）
// 要帶密鑰：標頭 Authorization: Bearer <密鑰>（或網址 ?key=<密鑰>）；密鑰是 Vercel 的 BACKUP_SECRET，沒設就用 CRON_SECRET
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const given = auth?.startsWith("Bearer ") ? auth.slice(7) : new URL(req.url).searchParams.get("key");
  if (!backupSecretOk(given)) return new NextResponse("unauthorized", { status: 401 });
  const { filename, body } = await buildBackup();
  await db().from("admin_log").insert({ actor_id: null, actor_name: "系統（每週自動備份）", action: "備份", reason: null, detail: body.counts });
  return new NextResponse(JSON.stringify(body), { headers: backupResponseHeaders(filename) });
}
