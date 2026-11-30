import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./supabase";
import { signStable } from "./stable-sign";
import { audienceLabel, audienceStats, audienceTag, finalistIds, inAudience, normalizeAudience, type Audience, type Person, type Viewer } from "./audience";
import { computeStandingsNow, getGroups, getMyReports, getOnboarding, getStandings, groupLabel } from "./data";
import { computeNovice } from "./novice";
import { getActiveSettings, rankingRange } from "./test-mode";
import { placeSelf } from "./home";
import { loadTeam } from "./team";
import { taipeiToday } from "./uber-time";
import type { Member } from "./session";
import type { RankedRow } from "./standings";

// 公告（2026/11/20 使用者要求）
// - 學員：內容框右側外緣的「📢 公告」標籤，點了從右邊滑出面板；有沒看過的公告時標籤出現紅點
// - 打開首頁有沒看過的就自動打開面板；每則按【我看過了 ✓】才算已讀（2026/11/21）
// - 置頂的排最前面（📌），其餘新的在前
// - 「重要」的公告：自動打開面板時先跳到這則
// - 上架中的公告全體共用暫存 2 分鐘（每頁都會讀），管理頁改公告時 revalidateTag(ANNOUNCEMENTS_TAG) 立刻清掉
// - 預約發布（2026/11/21）：publish_at 還沒到，學員看不到；到了就出現
// - 附圖（2026/11/21）：私人空間 announcement-images，一則最多 3 張，網址固定一段時間（stable-sign）
// - 下架＝removed_at 有值，學員看不到，已讀紀錄留著

export const ANNOUNCE_IMAGE_BUCKET = "announcement-images";
export const ANNOUNCE_IMAGE_MAX = 3;
export const ANNOUNCEMENTS_TAG = "announcements";

export type Announcement = {
  id: string;
  slug: string | null;
  title: string;
  body: string;
  linkUrl: string | null;
  linkLabel: string | null;
  pinned: boolean;
  important: boolean;
  publishAt: string;
  images: { path: string; url: string | null }[];
  removed: boolean;
  audience: Audience;
};

export type AnnStatus = "published" | "scheduled" | "removed";
export const statusOf = (a: Announcement, now = new Date()): AnnStatus =>
  a.removed ? "removed" : new Date(a.publishAt) > now ? "scheduled" : "published";

export type MyAnnouncement = Announcement & { read: boolean; tag: string | null };

const FIELDS = "id, slug, title, body, link_url, link_label, pinned, important, publish_at, images, removed_at, audience";

type Row = {
  id: string;
  slug: string | null;
  title: string;
  body: string;
  link_url: string | null;
  link_label: string | null;
  pinned: boolean;
  important: boolean;
  publish_at: string;
  images: string[] | null;
  removed_at: string | null;
  audience: unknown;
};

async function toAnns(rows: Row[]): Promise<Announcement[]> {
  const signed = await signStable(ANNOUNCE_IMAGE_BUCKET, rows.flatMap((r) => r.images ?? [])).catch(() => new Map<string, string>());
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    body: r.body,
    linkUrl: r.link_url,
    linkLabel: r.link_label,
    pinned: r.pinned,
    important: r.important,
    publishAt: r.publish_at,
    images: (r.images ?? []).map((path) => ({ path, url: signed.get(path) ?? null })),
    removed: !!r.removed_at,
    audience: normalizeAudience(r.audience),
  }));
}

const order = (a: Announcement, b: Announcement) => Number(b.pinned) - Number(a.pinned) || b.publishAt.localeCompare(a.publishAt);

// 上架中的公告（含預約中的；發布時間到了沒在讀的時候才判斷，預約時間一到就出現，不用等暫存過期）
const getLiveRows = unstable_cache(
  async (): Promise<Row[] | null> => {
    const { data, error } = await db().from("announcements").select(FIELDS).is("removed_at", null).order("publish_at", { ascending: false }).limit(100);
    if (error) {
      console.error("讀公告失敗", error.message);
      return null; // 不暫存錯誤：回 null 讓下一次再試
    }
    return data as Row[];
  },
  ["announcements-live"],
  { revalidate: 120, tags: [ANNOUNCEMENTS_TAG] },
);

// 學員看到的公告（上架中、發布時間已到）＋有沒有看過。資料表還沒建好時回空清單，網站照常能用
// 只回這個人是對象的公告：不是對象的內容不會送到手機，也不會有紅點（2026/11/23）
// 省用量：有「新手」「入圍者」公告時才多查這個人的進度和名次
export async function loadMyAnnouncements(me: Member): Promise<MyAnnouncement[]> {
  const [rows, { data: reads }] = await Promise.all([
    getLiveRows(),
    db().from("announcement_reads").select("announcement_id").eq("member_id", me.id),
  ]);
  if (!rows) return [];
  const now = new Date().toISOString();
  const live = rows.filter((r) => r.publish_at <= now).map((r) => ({ row: r, audience: normalizeAudience(r.audience) }));
  const needNovice = live.some((x) => x.audience.novice);
  const finalistAnns = live.filter((x) => x.audience.finalists).map((x) => x.row.id);
  const [novice, finalistNow, received, groups] = await Promise.all([
    needNovice ? isNoviceNow(me).catch(() => false) : false,
    finalistAnns.length ? isFinalistNow(me).catch(() => false) : false,
    finalistAnns.length
      ? db().from("announcement_recipients").select("announcement_id").eq("member_id", me.id).in("announcement_id", finalistAnns).then((r) => new Set((r.data ?? []).map((x) => x.announcement_id as string)))
      : new Set<string>(),
    live.some((x) => x.audience.groups.length) ? getGroups() : [],
  ]);
  const groupName = (no: number) => groupLabel(groups, no).group;
  const readSet = new Set((reads ?? []).map((r) => r.announcement_id as string));

  const mine: { row: Row; tag: string | null; forced: boolean }[] = [];
  for (const { row, audience } of live) {
    const v: Viewer = { id: me.id, group_no: me.group_no, roles: me.roles, novice, finalist: finalistNow || received.has(row.id) };
    if (!inAudience(audience, v)) continue;
    const tag = audienceTag(audience, v, groupName);
    mine.push({ row, tag, forced: tag === "給入圍者" }); // 入圍者公告一律當重要提醒跳出來
  }
  const byId = new Map(mine.map((m) => [m.row.id, m]));
  return (await toAnns(mine.map((m) => m.row)))
    .map((a) => ({ ...a, important: a.important || !!byId.get(a.id)?.forced, read: readSet.has(a.id), tag: byId.get(a.id)?.tag ?? null }))
    .sort(order);
}

// 還在新手 80 趟期間：已註冊、還沒達標、還沒過期
async function isNoviceNow(me: Pick<Member, "id">): Promise<boolean> {
  const ob = await getOnboarding(me.id);
  if (!ob || ob.prior_uber || !ob.registered_on) return false;
  const [settings, reports] = await Promise.all([getActiveSettings(), getMyReports(me.id, ob.registered_on)]);
  const p = computeNovice({
    registeredOn: ob.registered_on,
    startTrips: ob.start_trips ?? 0,
    startAsOf: ob.start_as_of,
    reports,
    today: taipeiToday(new Date()),
    days: settings.novice_days,
    target: settings.novice_target,
  });
  return p.status === "on_track" || p.status === "behind";
}

// 示範帳號不在排行榜上：只在他自己這邊放進名單算一次（同首頁的名次）
async function selfPlaced(me: Pick<Member, "id" | "name" | "group_no">, rows: RankedRow[]): Promise<RankedRow[]> {
  const settings = await getActiveSettings();
  const { start, end } = rankingRange(settings);
  const mine = (await getMyReports(me.id)).filter((r) => r.report_date >= start && r.report_date <= end);
  const lastAt = mine.map((r) => r.updated_at).sort().at(-1) ?? null;
  return placeSelf(rows, me, mine.reduce((s, r) => s + r.trips, 0), lastAt);
}

async function isFinalistNow(me: Member): Promise<boolean> {
  if (!me.competes) return false;
  const [settings, { rows }] = await Promise.all([getActiveSettings(), getStandings()]);
  const list = me.is_test ? await selfPlaced(me, rows) : rows;
  return finalistIds(list, settings.finalist_count).includes(me.id);
}

// 入圍者公告補發：把目前前 N 名（和名次變動前的前 N 名）記成收到過，之後掉出去也還看得到。
// 只在寫入時跑（回報、發布公告、每天定時），打開頁面不寫資料庫；沒有入圍者公告就只多一次小查詢。回傳新補發幾筆。
export async function syncFinalists(opt: { before?: RankedRow[]; me?: Pick<Member, "id" | "name" | "group_no" | "competes" | "is_test"> } = {}): Promise<number> {
  const { data: anns, error } = await db()
    .from("announcements")
    .select("id")
    .is("removed_at", null)
    .lte("publish_at", new Date().toISOString())
    .eq("audience->>finalists", "true");
  if (error) throw error;
  if (!anns?.length) return 0;
  const ids = anns.map((a) => a.id as string);
  const [settings, rows] = await Promise.all([getActiveSettings(), computeStandingsNow()]);
  const n = settings.finalist_count;
  const top = new Set([...finalistIds(rows, n), ...finalistIds(opt.before ?? [], n)]);
  if (opt.me?.is_test && opt.me.competes && finalistIds(await selfPlaced(opt.me, rows), n).includes(opt.me.id)) top.add(opt.me.id);
  if (!top.size) return 0;
  const { data: have, error: e2 } = await db().from("announcement_recipients").select("announcement_id, member_id").in("announcement_id", ids);
  if (e2) throw e2;
  const got = new Set((have ?? []).map((r) => `${r.announcement_id}|${r.member_id}`));
  const missing = ids.flatMap((announcement_id) => [...top].filter((member_id) => !got.has(`${announcement_id}|${member_id}`)).map((member_id) => ({ announcement_id, member_id })));
  if (!missing.length) return 0;
  const { error: e3 } = await db().from("announcement_recipients").upsert(missing, { onConflict: "announcement_id,member_id", ignoreDuplicates: true });
  if (e3) throw e3;
  return missing.length;
}

export async function markRead(memberId: string, ids: string[]) {
  if (!ids.length) return;
  const { error } = await db()
    .from("announcement_reads")
    .upsert(
      ids.map((id) => ({ announcement_id: id, member_id: memberId })),
      { onConflict: "announcement_id,member_id", ignoreDuplicates: true },
    );
  if (error) throw error;
}

export type AdminAnnouncement = Announcement & { readCount: number; targetCount: number; unread: string[]; audienceText: string; status: AnnStatus };

// 管理頁：全部公告（含預約中、下架的）＋「已讀 N／對象 M」和還沒看的名單。順序：預約中（時間早的在前）→ 已發布 → 已下架
export async function loadAllAnnouncements(people: Person[]): Promise<AdminAnnouncement[]> {
  const [{ data, error }, { data: reads }, groups] = await Promise.all([
    db().from("announcements").select(FIELDS).order("publish_at", { ascending: false }).limit(200),
    db().from("announcement_reads").select("announcement_id, member_id").limit(20000),
    getGroups(),
  ]);
  if (error) {
    console.error("讀公告失敗", error.message);
    return [];
  }
  const readsBy = new Map<string, Set<string>>();
  for (const r of reads ?? []) {
    const id = r.announcement_id as string;
    if (!readsBy.has(id)) readsBy.set(id, new Set());
    readsBy.get(id)!.add(r.member_id as string);
  }
  const anns = await toAnns(data as Row[]);
  const groupName = (no: number) => groupLabel(groups, no).group;

  // 新手、入圍者名單：有這類公告才查
  const now = new Date();
  const novice = new Set<string>();
  if (anns.some((a) => a.audience.novice)) {
    const team = await loadTeam(groups.map((g) => g.no), true, taipeiToday(now)).catch(() => []);
    for (const m of team) if (m.novice?.status === "on_track" || m.novice?.status === "behind") novice.add(m.id);
  }
  const finalistAnns = anns.filter((a) => a.audience.finalists).map((a) => a.id);
  let currentTop: string[] = [];
  const receivedBy = new Map<string, Set<string>>();
  if (finalistAnns.length) {
    const [settings, standings, rec] = await Promise.all([
      getActiveSettings(),
      getStandings(),
      db().from("announcement_recipients").select("announcement_id, member_id").in("announcement_id", finalistAnns),
    ]);
    currentTop = finalistIds(standings.rows, settings.finalist_count);
    for (const r of rec.data ?? []) {
      const id = r.announcement_id as string;
      if (!receivedBy.has(id)) receivedBy.set(id, new Set());
      receivedBy.get(id)!.add(r.member_id as string);
    }
  }

  const rank: Record<AnnStatus, number> = { scheduled: 0, published: 1, removed: 2 };
  return anns
    .map((a) => {
      const finalist = new Set([...currentTop, ...(receivedBy.get(a.id) ?? [])]);
      const s = audienceStats(a.audience, people, { novice, finalist }, readsBy.get(a.id) ?? new Set());
      return { ...a, readCount: s.read, targetCount: s.total, unread: s.unread, audienceText: audienceLabel(a.audience, groupName), status: statusOf(a, now) };
    })
    .sort((a, b) =>
      rank[a.status] - rank[b.status] ||
      (a.status === "scheduled" ? a.publishAt.localeCompare(b.publishAt) : order(a, b)),
    );
}
