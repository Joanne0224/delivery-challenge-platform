import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./supabase";
import { getSettings } from "./settings";

const COOKIE = "dk_session";

export type Role = "學員" | "外送關懷長" | "大隊長" | "管理員";

export type Member = {
  id: string;
  name: string;
  phone: string | null;
  group_no: number | null;
  roles: Role[];
  competes: boolean;
  prior_uber_hint: boolean;
  left_at: string | null;
  is_test: boolean;
  view_live_when_frozen: boolean; // 大隊長自己選蓋牌週要不要看最新排名
};

export const MEMBER_FIELDS = "id, name, phone, group_no, roles, competes, prior_uber_hint, left_at, is_test, view_live_when_frozen";

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(memberId: string, phoneUsed: string) {
  const settings = await getSettings();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(settings.session_expires_at);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;

  const { error } = await db().from("auth_sessions").insert({
    member_id: memberId,
    token_hash: hash(token),
    phone_used: phoneUsed,
    expires_at: expiresAt.toISOString(),
    user_agent: userAgent,
  });
  if (error) throw error;

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

// 看學員（2026/11/23）：管理員用學員的畫面瀏覽，只能看不能改。
// 這個 cookie 只有真正的管理員才有效；別人自己加上去也沒用。
export const VIEW_AS_COOKIE = "dk_view_as";

// 畫面上「現在是誰」：看學員時是那位學員，其他時候就是本人
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const real = await getRealMember();
  if (!real) return null;
  const id = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!id || !real.roles.includes("管理員")) return real;
  const { data } = await db().from("members").select(MEMBER_FIELDS).eq("id", id).is("left_at", null).maybeSingle();
  return (data as Member | null) ?? real;
});

// 正在看學員時回 { real, viewed }，沒有就回 null
export const getViewAs = cache(async (): Promise<{ real: Member; viewed: Member } | null> => {
  const [real, current] = await Promise.all([getRealMember(), getCurrentMember()]);
  return real && current && real.id !== current.id ? { real, viewed: current } : null;
});

// 真正登入的人；同一次請求只查一次資料庫。退出的人視同沒登入。
export const getRealMember = cache(async (): Promise<Member | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { data } = await db()
    .from("auth_sessions")
    .select(`expires_at, member:members!inner(${MEMBER_FIELDS})`)
    .eq("token_hash", hash(token))
    .maybeSingle();
  if (!data || new Date(data.expires_at) < new Date()) return null;
  const member = (Array.isArray(data.member) ? data.member[0] : data.member) as Member;
  if (member.left_at) return null;
  return member;
});

export async function requireMember(): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) redirect("/");
  return m;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db().from("auth_sessions").delete().eq("token_hash", hash(token));
  store.delete(COOKIE);
  store.delete(VIEW_AS_COOKIE);
}
