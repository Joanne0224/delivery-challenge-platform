import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/supabase";
import { getRealMember, VIEW_AS_COOKIE } from "@/lib/session";
import { isAdmin } from "@/lib/permissions";

// 看學員（2026/11/23）：只有管理員；每次開始查看都記進管理紀錄。預覽最多 2 小時，時間到自動回到自己
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sameSite = (req: Request) => {
  const origin = req.headers.get("origin");
  return !origin || new URL(origin).host === req.headers.get("host");
};

export async function POST(req: Request) {
  if (!sameSite(req)) return NextResponse.json({ error: "來源不對" }, { status: 403 });
  const real = await getRealMember();
  if (!real || !isAdmin(real)) return NextResponse.json({ error: "只有管理員可以看學員。" }, { status: 403 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id || !UUID.test(id)) return NextResponse.json({ error: "找不到這位學員。" }, { status: 422 });
  const { data: target } = await db().from("members").select("id, name, roles").eq("id", id).is("left_at", null).maybeSingle();
  if (!target || !(target.roles as string[]).includes("學員")) return NextResponse.json({ error: "找不到這位學員。" }, { status: 422 });
  const { error } = await db().from("admin_log").insert({ actor_id: real.id, actor_name: real.name, action: "看學員", target_id: target.id, target_name: target.name });
  if (error) throw error; // 記不進管理紀錄就不開放查看
  (await cookies()).set(VIEW_AS_COOKIE, target.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 2 * 3600 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!sameSite(req)) return NextResponse.json({ error: "來源不對" }, { status: 403 });
  (await cookies()).delete(VIEW_AS_COOKIE);
  return NextResponse.json({ ok: true });
}
