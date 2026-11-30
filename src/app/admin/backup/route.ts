import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";
import { backupResponseHeaders, buildBackup } from "@/lib/backup";
import { db } from "@/lib/supabase";

// 管理頁「立即下載備份」：只有管理員；內容跟每週自動備份一樣
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const me = await getCurrentMember().catch(() => null);
  if (!me || !isAdmin(me)) return new NextResponse("沒有權限", { status: 403 });
  const { filename, body } = await buildBackup();
  await db().from("admin_log").insert({ actor_id: me.id, actor_name: me.name, action: "下載備份", reason: null, detail: body.counts });
  return new NextResponse(JSON.stringify(body), { headers: backupResponseHeaders(filename) });
}
