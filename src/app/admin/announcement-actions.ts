"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/supabase";
import { requireMember } from "@/lib/session";
import { can } from "@/lib/permissions";
import { ANNOUNCE_IMAGE_BUCKET, ANNOUNCE_IMAGE_MAX, ANNOUNCEMENTS_TAG, syncFinalists } from "@/lib/announcements";
import { EVERYONE, hasTarget, normalizeAudience, type Audience } from "@/lib/audience";

export type AnnState = { error?: string; ok?: string; seq?: number };

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 手機端已壓到 400 KB 內，這裡只擋異常的檔

async function requireAnnouncer() {
  const me = await requireMember();
  if (!can(me, "announce")) throw new Error("沒有權限");
  return me;
}

async function log(actorId: string, actorName: string, action: string, title: string, detail?: unknown) {
  await db().from("admin_log").insert({ actor_id: actorId, actor_name: actorName, action, target_name: title, detail: detail ?? null });
}

// 「2026-11-22T08:00」（台灣時間，datetime-local 送來的）→ ISO；空白＝立刻發布
function parsePublishAt(v: string): string | null | "invalid" {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return "invalid";
  const t = new Date(`${v}:00+08:00`);
  return Number.isNaN(t.getTime()) ? "invalid" : t.toISOString();
}

const refresh = () => {
  revalidateTag(ANNOUNCEMENTS_TAG);
  revalidatePath("/", "layout");
};

// 表單送來的對象；沒帶欄位＝所有人，帶了但什麼都沒選＝不能發
function parseAudience(v: FormDataEntryValue | null): Audience | null {
  if (v == null || v === "") return EVERYONE;
  try {
    const a = normalizeAudience(JSON.parse(String(v)));
    return hasTarget(a) ? a : null;
  } catch {
    return null;
  }
}

// 新增或修改（有 id 就是修改）
export async function saveAnnouncementAction(prev: AnnState, form: FormData): Promise<AnnState> {
  const seq = (prev.seq ?? 0) + 1;
  const me = await requireAnnouncer();

  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").trim();
  if (!title) return { seq, error: "請填標題。" };
  if (title.length > 60) return { seq, error: "標題請在 60 字以內。" };
  let linkUrl = String(form.get("link_url") ?? "").trim() || null;
  if (linkUrl && !/^https?:\/\//.test(linkUrl)) linkUrl = "https://" + linkUrl;
  const linkLabel = linkUrl ? String(form.get("link_label") ?? "").trim() || null : null;

  const publishAt = parsePublishAt(String(form.get("publish_at") ?? ""));
  if (publishAt === "invalid") return { seq, error: "發布時間格式不對。" };
  const audience = parseAudience(form.get("audience"));
  if (!audience) return { seq, error: "請至少選一個對象。" };

  // 附圖：留下勾選保留的舊圖，再加新上傳的；最多 3 張
  const keep = form.getAll("keep_image").map(String);
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (keep.length + files.length > ANNOUNCE_IMAGE_MAX) return { seq, error: `附圖最多 ${ANNOUNCE_IMAGE_MAX} 張。` };
  for (const f of files) {
    if (!f.type.startsWith("image/")) return { seq, error: "附圖請上傳圖片檔。" };
    if (f.size > MAX_IMAGE_BYTES) return { seq, error: "圖片太大了，請換一張。" };
  }
  const uploaded: string[] = [];
  for (const f of files) {
    const path = `a/${randomUUID()}.jpg`;
    const { error } = await db().storage.from(ANNOUNCE_IMAGE_BUCKET).upload(path, f, { contentType: f.type, upsert: false });
    if (error) throw error;
    uploaded.push(path);
  }

  const row = {
    title,
    body,
    link_url: linkUrl,
    link_label: linkLabel,
    pinned: form.get("pinned") === "on",
    important: form.get("important") === "on",
    images: [...keep, ...uploaded],
    audience,
  };
  const scheduled = publishAt && new Date(publishAt) > new Date();
  const id = String(form.get("id") ?? "");

  if (id) {
    const { data: before } = await db().from("announcements").select("images, publish_at").eq("id", id).single();
    // 修改時：沒填發布時間就維持原本的（已發布的不會變回預約）
    const patch = { ...row, ...(publishAt ? { publish_at: publishAt } : {}) };
    const { error } = await db().from("announcements").update(patch).eq("id", id);
    if (error) throw error;
    const dropped = ((before?.images as string[]) ?? []).filter((p) => !keep.includes(p));
    if (dropped.length) await db().storage.from(ANNOUNCE_IMAGE_BUCKET).remove(dropped);
    await log(me.id, me.name, "修改公告", title, { publish_at: patch.publish_at ?? before?.publish_at, images: patch.images.length, audience });
    await syncFinalists().catch(() => 0);
    refresh();
    return { seq, ok: "已儲存。" };
  }

  const { error } = await db()
    .from("announcements")
    .insert({ ...row, publish_at: publishAt ?? new Date().toISOString(), created_by: me.id, created_by_name: me.name });
  if (error) throw error;
  await log(me.id, me.name, scheduled ? "預約公告" : "發布公告", title, { publish_at: publishAt, audience });
  await syncFinalists().catch(() => 0);
  refresh();
  return { seq, ok: scheduled ? `已預約「${title}」，時間到才會讓學員看到。` : `已發布「${title}」。` };
}

// 置頂／重要／下架／立即發布 的切換
export async function toggleAnnouncementAction(form: FormData) {
  const me = await requireAnnouncer();
  const id = String(form.get("id") ?? "");
  const field = String(form.get("field") ?? "");
  const { data: cur, error: e } = await db().from("announcements").select("title, pinned, important, removed_at").eq("id", id).single();
  if (e) throw e;
  let patch: Record<string, unknown>;
  let action: string;
  if (field === "pinned") [patch, action] = [{ pinned: !cur.pinned }, cur.pinned ? "取消置頂公告" : "置頂公告"];
  else if (field === "important") [patch, action] = [{ important: !cur.important }, cur.important ? "取消重要公告" : "標記重要公告"];
  else if (field === "removed") [patch, action] = [{ removed_at: cur.removed_at ? null : new Date().toISOString() }, cur.removed_at ? "重新上架公告" : "下架公告"];
  else if (field === "publish_now") [patch, action] = [{ publish_at: new Date().toISOString() }, "預約公告立即發布"];
  else throw new Error("不認得的動作");
  const { error } = await db().from("announcements").update(patch).eq("id", id);
  if (error) throw error;
  await log(me.id, me.name, action, cur.title);
  if (field === "publish_now" || field === "removed") await syncFinalists().catch(() => 0);
  refresh();
}
