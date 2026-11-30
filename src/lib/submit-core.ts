import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "./supabase";
import type { Member } from "./session";
import { isStudent } from "./permissions";
import type { Settings } from "./settings";
import { getActiveSettings } from "./test-mode";
import { computeStandingsNow, getMyReports, getOnboarding, getStandings, SLOTS, STANDINGS_TAG, TEAM_TAG, type Slot } from "./data";
import { normalizeSlot, slotVariants, writeSlot } from "./slots";
import { computeNovice } from "./novice";
import { demoLadder, nextNoviceBonus, placeSelf, type NextBonus } from "./home";
import { isKeptDemo } from "./demo-accounts";
import type { RankedRow } from "./standings";
import { checkReportDate, dateParts, formatDate, isFrozen, mondayOf, taipeiToday } from "./uber-time";
import { hoursBadges, kingBadges, kingThresholds, minutesByDayAndWeek, newlyEarned, noviceBadges, type NewBadge } from "./badges";
import { getWorkHours } from "./work-hours";
import { SLOGAN } from "./texts";
import { broadcastLeaderboardUpdated } from "./realtime";
import { syncFinalists } from "./announcements";
import { parseHM } from "./hours";
const KINDS = ["report", "hours", "punch", "extra"];
import { hourlyRate, parseIncome } from "./earnings";
import { defaultCoverFrom, validCover } from "./subsidy";
import { checkHours, checkTrips, normalizeLimits } from "./anomaly";
import { hoursSig, NO_ROW, type ExtraPayload, type HoursPayload, type PunchPayload, type ReportPayload, type SubmitBody, type SubmitState } from "./submit-types";
import { closeStaleSessions } from "./work-hours";
import { featuresFor } from "./features";
import { formatMinutes } from "./hours";
import { overlapsAny, parseSessionEdit, sessionCap, sessionMinutes, taipeiDate } from "./punch";

const CHEERS = ["辛苦了 🧡", `${SLOGAN}！`, "穩穩騎，平安最重要 🛵", `${SLOGAN} 💪`, "今天也很棒 ✨"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONFLICT = "這筆已經在別的裝置改過，暫存的內容沒有蓋過去，請再確認一次。";

export type SubmitOutcome = { status: number; state: SubmitState };

// 收到一次送出：同一個編號只處理一次；前一次其實成功、只是手機沒收到回應時，直接回當時的結果（含慶祝卡）
export async function handleSubmit(me: Member, body: SubmitBody): Promise<SubmitOutcome> {
  if (!UUID.test(String(body?.request_id)) || !KINDS.includes(body.kind) || !body.payload) {
    return { status: 422, state: { error: "送出的內容不完整，請重新填一次。" } };
  }
  const claim = await claimRequest(me.id, body);
  if (claim) return claim;
  try {
    const state =
      body.kind === "report"
        ? await saveReport(me, body.payload as ReportPayload, body)
        : body.kind === "hours"
          ? await saveHours(me, body.payload as HoursPayload, body)
          : body.kind === "punch"
            ? await savePunch(me, body.payload as PunchPayload)
            : await saveExtra(me, body.payload as ExtraPayload);
    if (state.error) {
      await db().from("submit_receipts").delete().eq("request_id", body.request_id); // 沒存成功：之後可以用同一個編號再試
      return { status: 422, state };
    }
    await db().from("submit_receipts").update({ result: state }).eq("request_id", body.request_id);
    return { status: 200, state };
  } catch (e) {
    await db().from("submit_receipts").delete().eq("request_id", body.request_id);
    throw e;
  }
}

async function claimRequest(memberId: string, body: SubmitBody): Promise<SubmitOutcome | null> {
  const row = { request_id: body.request_id, member_id: memberId, kind: body.kind };
  const { error } = await db().from("submit_receipts").insert(row);
  if (!error) return null;
  if (error.code !== "23505") throw error;
  const { data } = await db().from("submit_receipts").select("member_id, result, created_at").eq("request_id", body.request_id).maybeSingle();
  if (!data || data.member_id !== memberId) return { status: 422, state: { error: "這筆送出的編號不對，請重新填一次。" } };
  if (data.result) return { status: 200, state: data.result as SubmitState };
  // 上一次還在處理中：請手機等一下再試；卡超過 1 分鐘（伺服器中途掛掉）就重新處理
  if (Date.now() - Date.parse(data.created_at) < 60_000) return { status: 409, state: {} };
  await db().from("submit_receipts").delete().eq("request_id", body.request_id);
  const { error: again } = await db().from("submit_receipts").insert(row);
  if (again) return { status: 409, state: {} };
  return null;
}

async function saveReport(me: Member, p: ReportPayload, body: SubmitBody): Promise<SubmitState> {
  if (!isStudent(me)) return { error: "你的身分不用回報趟數。" };
  const settings = await getActiveSettings();
  if (!settings.reporting_open) return { error: "回報暫時關閉中，請稍後再試。" };
  const date = String(p.date ?? "");
  const check = checkReportDate(date, new Date(), settings);
  if (!check.ok) return { error: check.reason };
  const slot = String(p.slot ?? "") as Slot;
  if (!SLOTS.includes(slot)) return { error: "請先選時段。" };

  const isDelete = p.intent === "delete";
  let trips: number | null = null;
  if (!isDelete) {
    trips = Number(p.trips);
    if (!Number.isInteger(trips) || trips < 1 || trips > 200) return { error: "趟數請填 1 到 200。" };
  }

  // 改之前是幾趟（慶祝畫面要顯示「＋幾趟」）；舊回報的 income 原樣保留
  const { data: before } = await db().from("reports").select("trips, income").eq("member_id", me.id).eq("report_date", date).in("slot", slotVariants(slot)).maybeSingle();

  // 暫存重送：資料庫的值不是這支手機知道的＝別的裝置改過，不覆蓋
  if (body.retry && body.known) {
    const cur = before ? String(before.trips) : NO_ROW;
    if (cur !== String(trips) && !body.known.includes(cur)) return { error: CONFLICT };
  }

  // 送出前的名次（共用暫存，每次有人回報都會清掉）：慶祝卡判斷「有沒有往前」、入圍者公告補發。讀不到也不能擋住回報
  const rowsBefore: RankedRow[] = me.competes && !me.is_test ? await getStandings().then((s) => s.rows).catch(() => []) : [];

  const { data: action, error } = await db().rpc("save_report", {
    p_actor: me.id,
    p_member: me.id,
    p_date: date,
    p_slot: writeSlot(slot), // 見 lib/slots.ts：資料庫改名前後都有效
    p_trips: trips,
    p_income: before?.income ?? null,
    p_reason: null,
    p_is_test: me.is_test || settings.test_mode, // 測試模式中的回報一律標為測試，結束時清掉
  });
  if (error) throw error;

  revalidateTag(STANDINGS_TAG);
  revalidatePath("/me");
  await broadcastLeaderboardUpdated().catch(() => undefined); // 開著排行榜的人馬上更新
  // 以下都失敗也不影響已存好的回報
  const added = await syncFinalists({ before: rowsBefore, me }).catch((e) => (console.error("補發入圍者公告失敗", e), 0));
  if (added) revalidatePath("/", "layout");
  await refreshAlerts(me, date, settings).catch((e) => console.error("更新異常清單失敗", e));

  const label = `${formatDate(date)} ${slot}`;
  if (action === "刪除") return { ok: `已刪除 ${label} 的回報。` };
  if (action === "沒有變更") return { ok: `${label} 的數字沒有變。` };
  const delta = (trips ?? 0) - (before?.trips ?? 0);
  if (delta <= 0) return { ok: `已改成 ${label} ${trips} 趟。` };
  const [rank, bonus, badges] = await Promise.all([
    rankLine(me, delta, rowsBefore, date, settings).catch(() => ({ line: null, rankUp: false })),
    noviceBonus(me.id, settings).catch(() => null),
    tripBadges(me.id, settings, date, slot, before?.trips ?? 0).catch((e) => (console.error("算徽章失敗", e), [] as NewBadge[])),
  ]);
  return {
    ok: `${action === "修改" ? "已修改" : "已回報"}：${label} ${trips} 趟`,
    celebrate: { date, delta, cheer: CHEERS[Math.floor(Math.random() * CHEERS.length)], line: rank.line, rankUp: rank.rankUp, bonus, badges: badges.length ? badges : undefined },
  };
}

// 今天工作卡：一天一筆，可改；日期規則同回報；收入必填（可以 0）；達到每天目標的那一次回 reached
async function saveHours(me: Member, p: HoursPayload, body: SubmitBody): Promise<SubmitState> {
  if (!isStudent(me)) return { error: "你的身分不用填工時。" };
  const settings = await getActiveSettings();
  if (!settings.reporting_open) return { error: "回報暫時關閉中，請稍後再試。" };
  const date = String(p.date ?? "");
  const check = checkReportDate(date, new Date(), settings);
  if (!check.ok) return { error: check.reason };
  const uber = parseHM(p.uber_h, p.uber_m);
  const job = parseHM(p.job_h, p.job_m);
  if (uber == null || job == null) return { error: "時數請填整數：「時」0 到 24、「分」0 到 59。" };
  if (uber + job > 1440) return { error: "一天最多 24 小時，請再確認一下。" };
  const income = parseIncome(p.income);
  if (income == null) return { error: "請填今天外送收入（沒收入填 0）。" };
  if (Number.isNaN(income) || income > 1_000_000) return { error: "外送收入請填整數（元），不能是負數。" };

  const rate = hourlyRate(income, uber);
  // 補貼（2026/11/28 搬到工作卡，不必填）：先檢查，工時存好後再存
  const extraAmt = parseIncome(p.extra_amount);
  const extraId = p.extra_id ? Number(p.extra_id) : null;
  if (extraAmt != null && (Number.isNaN(extraAmt) || extraAmt < 1 || extraAmt > 1_000_000)) return { error: "補貼金額請填 1 以上的整數（元）；沒有補貼就空白。" };
  if (extraAmt != null && !settings.test_mode && date < settings.comp_start) return { error: `補貼從 ${formatDate(settings.comp_start)} 開跑日起才能填。` };
  // 補貼關著時（舊畫面送來的也一樣）：不動補貼
  const extraOn = featuresFor(settings, me).extra && p.extra_amount !== undefined;
  // 補哪兩週（2026/11/28）：沒送來（舊畫面）就用預設的入帳前兩週
  const extraCover = p.extra_cover ? String(p.extra_cover) : defaultCoverFrom(date);
  if (extraAmt != null && !validCover(date, extraCover)) return { error: "「補哪兩週」請重新選一次。" };
  const saveExtraHere = () => (extraOn ? syncDayExtra(me, settings, date, extraId, extraAmt, String(p.extra_note ?? ""), extraCover) : Promise.resolve());
  const { data: before } = await db().from("work_hours").select("uber_minutes, job_minutes, income").eq("member_id", me.id).eq("work_date", date).maybeSingle();
  const next = hoursSig(uber, job, income);
  if (body.retry && body.known) {
    const cur = before ? hoursSig(before.uber_minutes, before.job_minutes, before.income) : NO_ROW;
    if (cur !== next && !body.known.includes(cur)) return { error: CONFLICT };
  }
  // 寫之前先比對：跟原本一樣就不寫資料庫
  if (before && before.uber_minutes === uber && before.job_minutes === job && before.income === income) {
    await saveExtraHere();
    return { ok: "工時已儲存", rate };
  }
  const now = new Date().toISOString();
  // 已有的那筆只改內容（測試期間改到的正式紀錄維持正式）；新的一筆在測試模式中標成測試
  const { error } = before
    ? await db().from("work_hours").update({ uber_minutes: uber, job_minutes: job, income, updated_at: now }).eq("member_id", me.id).eq("work_date", date)
    : await db().from("work_hours").insert({ member_id: me.id, work_date: date, uber_minutes: uber, job_minutes: job, income, is_test: me.is_test || settings.test_mode });
  if (error) throw error;
  await saveExtraHere();
  revalidatePath("/me");
  revalidateTag(TEAM_TAG);
  await refreshAlerts(me, date, settings).catch((e) => console.error("更新異常清單失敗", e));

  const target = settings.daily_hours_target * 60;
  const prevTotal = before ? before.uber_minutes + before.job_minutes : 0;
  const total = uber + job;
  const badges = total > prevTotal ? await workBadges(me.id, settings, date, prevTotal).catch((e) => (console.error("算徽章失敗", e), [] as NewBadge[])) : [];
  return { ok: "工時已儲存", rate, reached: prevTotal < target && total >= target ? total : undefined, badges: badges.length ? badges : undefined };
}

// 🛵 打卡（2026/11/27）：開始外送、收工、改一段、刪一段。回報趟數、存工作卡都不會結束計時
// 開始、收工用手機按下去的時間（訊號不好暫存後重送也準）；太舊或未來的不收
async function savePunch(me: Member, p: PunchPayload): Promise<SubmitState> {
  if (!isStudent(me)) return { error: "你的身分不用打卡。" };
  const settings = await getActiveSettings();
  if (!featuresFor(settings, me).punch) return { error: "打卡功能還沒開放，請直接在工作卡填外送上線時間。" };
  if (!settings.reporting_open) return { error: "回報暫時關閉中，請稍後再試。" };
  const now = new Date();
  await closeStaleSessions(me.id, settings, now); // 先把忘了收工、過了隔天 04:00 的停掉
  const nowMs = now.getTime();
  const at = typeof p.at === "number" && Number.isFinite(p.at) ? Math.min(p.at, nowMs) : nowMs;
  if (nowMs - at > 26 * 3600_000) return { error: "這次打卡暫存太久了，沒有送出。請到工作卡直接填外送時間。" };

  let date: string;
  let state: SubmitState;
  if (p.action === "start") {
    date = taipeiDate(at);
    const check = checkReportDate(date, now, settings);
    if (!check.ok) return { error: check.reason };
    const { data: later } = await db().from("work_sessions").select("id").eq("member_id", me.id).gt("ended_at", new Date(at).toISOString()).limit(1);
    if (later?.length) return { error: "開始時間跟已經打卡的時段重疊，沒有開始計時。請到「打卡紀錄」確認。" };
    const { error } = await db().from("work_sessions").insert({ member_id: me.id, work_date: date, started_at: new Date(at).toISOString(), is_test: me.is_test || settings.test_mode });
    if (error?.code === "23505") return { ok: "已經在計時中了" }; // 別的手機已經按過開始
    if (error) throw error;
    state = { ok: "🛵 開始外送，路上小心！" };
  } else if (p.action === "stop") {
    const { data: open } = await db().from("work_sessions").select("id, work_date, started_at").eq("member_id", me.id).is("ended_at", null).maybeSingle();
    if (!open) return { ok: "已經收工了" }; // 別的手機已經按過收工、或自動收工了
    // 那天所在的週已經鎖住（週一中午 12:00 後）：只停下來，不加進外送時間（2026/11/28）
    const lock = checkReportDate(open.work_date as string, now, settings);
    if (!lock.ok) {
      const fin = Math.min(Math.max(at, Date.parse(open.started_at as string) + 1000), sessionCap(open.work_date as string));
      const { error } = await db().from("work_sessions").update({ ended_at: new Date(fin).toISOString(), auto_closed: true, updated_at: now.toISOString() }).eq("id", open.id).is("ended_at", null);
      if (error) throw error;
      revalidatePath("/me");
      revalidateTag(TEAM_TAG);
      return { ok: "已停止計時；這段那一週已經鎖住，沒有加進外送時間。有問題請在群組留言並 @管理員。" };
    }
    const before = await uberOf(me.id, open.work_date as string);
    const { data, error } = await db().rpc("stop_work_session", { p_member: me.id, p_at: new Date(at).toISOString() });
    if (error) throw error;
    if (!data) return { ok: "已經收工了" }; // 別的手機已經按過收工、或自動收工了
    const r = data as { work_date: string; minutes: number; auto_closed: boolean };
    date = r.work_date;
    // 學員選「用打卡時間取代」（2026/11/28）：外送時間改成這天各段打卡加總，手動填的不留
    let replaced = false;
    if (p.mode === "replace") replaced = await replaceWithPunch(me.id, date);
    const after = await uberOf(me.id, date);
    const tail = replaced ? `，外送時間改成打卡加總 ${formatMinutes(after)}` : "，已加進外送時間";
    state = { ok: r.auto_closed ? "⚠️ 超過隔天 04:00，停在 04:00，請確認這段的時間" : `🏁 收工！這段 ${formatMinutes(r.minutes)}${tail}`, ...(await afterPunch(me, settings, date, after - before)) };
  } else if (p.action === "edit" || p.action === "delete") {
    const id = Number(p.id);
    const { data: s } = await db().from("work_sessions").select("work_date, ended_at").eq("id", id).eq("member_id", me.id).maybeSingle();
    if (!s) return { error: "找不到這段打卡紀錄，可能已經刪掉了。" };
    date = s.work_date as string;
    const check = checkReportDate(date, now, settings);
    if (!check.ok) return { error: check.reason };
    if (p.action === "edit") {
      if (!s.ended_at) return { error: "還在計時的那段，收工後才能改。" };
      const e = parseSessionEdit(date, String(p.start ?? ""), String(p.end ?? ""), nowMs);
      if (!e.ok) return { error: e.reason };
      // 同一個人的其他段（前一天跨午夜過來的、還在計時的都算）不能重疊
      const { data: others, error: oe } = await db()
        .from("work_sessions")
        .select("started_at, ended_at")
        .eq("member_id", me.id)
        .neq("id", id)
        .lt("started_at", new Date(e.end).toISOString())
        .or(`ended_at.gt.${new Date(e.start).toISOString()},ended_at.is.null`);
      if (oe) throw oe;
      if (overlapsAny(e.start, e.end, others ?? [], nowMs)) return { error: "這個時間跟其他打卡的時段重疊，請改一下。" };
      const { data, error } = await db().rpc("edit_work_session", { p_member: me.id, p_id: id, p_start: new Date(e.start).toISOString(), p_end: new Date(e.end).toISOString() });
      if (error) throw error;
      const r = data as { minutes: number; delta: number } | null;
      if (!r) return { error: "找不到這段打卡紀錄，可能已經刪掉了。" };
      state = { ok: `已改好：這段 ${formatMinutes(r.minutes)}`, ...(r.delta > 0 ? await afterPunch(me, settings, date, r.delta) : {}) };
    } else {
      const { error } = await db().rpc("delete_work_session", { p_member: me.id, p_id: id });
      if (error) throw error;
      state = { ok: s.ended_at ? "已刪掉這段，外送時間也扣回來了" : "已取消這次計時" };
    }
  } else return { error: "送出的內容不完整，請重新填一次。" };

  revalidatePath("/me");
  revalidateTag(TEAM_TAG);
  await refreshAlerts(me, date, settings).catch((e) => console.error("更新異常清單失敗", e));
  return state;
}

async function uberOf(memberId: string, date: string): Promise<number> {
  const { data } = await db().from("work_hours").select("uber_minutes").eq("member_id", memberId).eq("work_date", date).maybeSingle();
  return data?.uber_minutes ?? 0;
}

// 外送時間改成這天已收工各段的加總（不超過 24 小時減本業）；不一樣才寫
async function replaceWithPunch(memberId: string, date: string): Promise<boolean> {
  const [{ data: list, error }, { data: h }] = await Promise.all([
    db().from("work_sessions").select("started_at, ended_at").eq("member_id", memberId).eq("work_date", date).not("ended_at", "is", null),
    db().from("work_hours").select("uber_minutes, job_minutes").eq("member_id", memberId).eq("work_date", date).maybeSingle(),
  ]);
  if (error) throw error;
  if (!h) return false;
  const sum = (list ?? []).reduce((t, x) => t + sessionMinutes(Date.parse(x.started_at), Date.parse(x.ended_at!)), 0);
  const next = Math.max(0, Math.min(1440 - h.job_minutes, sum));
  if (next === h.uber_minutes) return false;
  const { error: e } = await db().from("work_hours").update({ uber_minutes: next, updated_at: new Date().toISOString() }).eq("member_id", memberId).eq("work_date", date);
  if (e) throw e;
  return true;
}

// 收工後：今天剛達標（每天 8 小時）就慶祝，順便看有沒有新的工時徽章
async function afterPunch(me: Member, settings: Settings, date: string, added: number): Promise<SubmitState> {
  if (added <= 0) return {}; // 取代後變少：不慶祝
  const { data: h } = await db().from("work_hours").select("uber_minutes, job_minutes").eq("member_id", me.id).eq("work_date", date).maybeSingle();
  if (!h) return {};
  const total = h.uber_minutes + h.job_minutes;
  const prevTotal = Math.max(0, total - added);
  const target = settings.daily_hours_target * 60;
  const badges = await workBadges(me.id, settings, date, prevTotal).catch((e) => (console.error("算徽章失敗", e), [] as NewBadge[]));
  return { reached: prevTotal < target && total >= target ? total : undefined, badges: badges.length ? badges : undefined };
}

// 工作卡裡的補貼：有金額就新增或改那一筆；原本有、金額清空就刪掉；沒變不寫
async function syncDayExtra(me: Member, settings: Settings, date: string, id: number | null, amount: number | null, noteIn: string, cover: string) {
  const note = noteIn.trim().slice(0, 40) || "Uber 保障補貼";
  let changed = false;
  const cur = id ? (await db().from("extra_income").select("income_date, amount, note, cover_from").eq("id", id).eq("member_id", me.id).maybeSingle()).data : null;
  if (cur && amount == null) {
    const { error } = await db().from("extra_income").delete().eq("id", id!).eq("member_id", me.id);
    if (error) throw error;
    changed = true;
  } else if (cur && amount != null) {
    if (cur.amount !== amount || cur.note !== note || cur.income_date !== date || cur.cover_from !== cover) {
      const { error } = await db().from("extra_income").update({ amount, note, income_date: date, cover_from: cover, updated_at: new Date().toISOString() }).eq("id", id!).eq("member_id", me.id);
      if (error) throw error;
      changed = true;
    }
  } else if (amount != null) {
    const { error } = await db().from("extra_income").insert({ member_id: me.id, income_date: date, amount, note, cover_from: cover, is_test: me.is_test || settings.test_mode });
    if (error) throw error;
    changed = true;
  }
  if (changed) {
    revalidatePath("/records");
    revalidatePath("/me");
    revalidateTag(TEAM_TAG);
  }
}

// 💵 補貼／其他收入（2026/11/27）：不算趟數、不排名；日期在開跑日到今天（不超過比賽最後一天），最後截止後不能改
async function saveExtra(me: Member, p: ExtraPayload): Promise<SubmitState> {
  if (!isStudent(me)) return { error: "你的身分不用填補貼。" };
  const settings = await getActiveSettings();
  if (!featuresFor(settings, me).extra) return { error: "補貼功能還沒開放。" };
  const now = new Date();
  if (now >= new Date(settings.final_deadline)) return { error: "比賽已經截止，不能再改補貼。有問題請在群組留言並 @管理員。" };
  if (p.action === "delete") {
    const { data, error } = await db().from("extra_income").delete().eq("id", Number(p.id)).eq("member_id", me.id).select("id");
    if (error) throw error;
    if (!data?.length) return { error: "找不到這筆，可能已經刪掉了。" };
  } else {
    const date = String(p.date ?? "");
    const today = taipeiToday(now);
    const last = [today, settings.comp_end].sort()[0];
    const first = settings.test_mode ? mondayOf(settings.comp_start) : settings.comp_start;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < first || date > last) return { error: `日期要在 ${formatDate(first)} 到 ${formatDate(last)} 之間。` };
    const amount = parseIncome(p.amount);
    if (amount == null) return { error: "請填金額。" };
    if (Number.isNaN(amount) || amount < 1 || amount > 1_000_000) return { error: "金額請填 1 以上的整數（元）。" };
    const note = String(p.note ?? "").trim().slice(0, 40) || "Uber 保障補貼";
    const cover = p.cover ? String(p.cover) : defaultCoverFrom(date);
    if (!validCover(date, cover)) return { error: "「補哪兩週」請重新選一次。" };
    const row = { income_date: date, amount, note, cover_from: cover, updated_at: now.toISOString() };
    const { error } = p.id
      ? await db().from("extra_income").update(row).eq("id", Number(p.id)).eq("member_id", me.id)
      : await db().from("extra_income").insert({ ...row, member_id: me.id, is_test: me.is_test || settings.test_mode });
    if (error) throw error;
  }
  revalidatePath("/records");
  revalidatePath("/me");
  revalidateTag(TEAM_TAG);
  return { ok: p.action === "delete" ? "已刪掉這筆" : "已儲存補貼" };
}

// 回報後剛拿到的徽章（外送王累計、新手里程碑）：用存好的回報算「現在」，把這個時段換回舊趟數算「送出前」
async function tripBadges(memberId: string, settings: Settings, date: string, slot: string, beforeTrips: number): Promise<NewBadge[]> {
  const after = await getMyReports(memberId);
  const before = after.map((r) => (r.report_date === date && r.slot === slot ? { ...r, trips: beforeTrips } : r));
  const counted = (list: typeof after) => list.filter((r) => settings.test_mode || (r.report_date >= settings.comp_start && r.report_date <= settings.comp_end)).reduce((s, r) => s + r.trips, 0);
  const t = kingThresholds(settings.king_badge_thresholds);
  const out = newlyEarned(kingBadges(counted(before), t), kingBadges(counted(after), t));
  const ob = await getOnboarding(memberId);
  if (ob && !ob.prior_uber) {
    const today = taipeiToday(new Date());
    const nov = (list: typeof after) =>
      computeNovice({ registeredOn: ob.registered_on, startTrips: ob.start_trips ?? 0, startAsOf: ob.start_as_of, reports: list, today, days: settings.novice_days, target: settings.novice_target }).done;
    out.unshift(...newlyEarned(noviceBadges(nov(before), settings.novice_target), noviceBadges(nov(after), settings.novice_target)));
  }
  return out;
}

// 存工作卡後剛拿到的工時徽章（8 小時達人、一週 40 小時）：這一天換回舊的分鐘數算「送出前」
async function workBadges(memberId: string, settings: Settings, date: string, beforeMinutes: number): Promise<NewBadge[]> {
  const from = mondayOf(settings.comp_start);
  const rows = (await getWorkHours(from, "2099-12-31", [memberId])).map((h) => ({ date: h.work_date, minutes: h.uber_minutes + h.job_minutes }));
  const prev = rows.map((r) => (r.date === date ? { ...r, minutes: beforeMinutes } : r));
  const calc = (list: typeof rows) => {
    const m = minutesByDayAndWeek(list, mondayOf);
    return hoursBadges(m.days, m.weeks, settings.daily_hours_target, settings.weekly_hours_target);
  };
  return newlyEarned(calc(prev), calc(rows));
}

// 異常清單：用資料庫裡這天最新的數字重算。改回正常就拿掉；數字變了就回到「待處理」；沒變化不寫
async function refreshAlerts(me: Pick<Member, "id" | "is_test">, date: string, settings: Settings) {
  const limits = normalizeLimits(settings.alert_limits);
  const [r, h, a] = await Promise.all([
    db().from("reports").select("slot, trips").eq("member_id", me.id).eq("report_date", date),
    db().from("work_hours").select("uber_minutes, job_minutes, income").eq("member_id", me.id).eq("work_date", date).maybeSingle(),
    db().from("data_alerts").select("id, slot, code, value").eq("member_id", me.id).eq("work_date", date),
  ]);
  if (r.error) throw r.error;
  if (h.error) throw h.error;
  if (a.error) throw a.error;
  const flags = [
    ...checkTrips((r.data ?? []).map((x) => ({ slot: normalizeSlot(x.slot), trips: x.trips })), limits),
    ...(h.data ? checkHours({ uber: h.data.uber_minutes, job: h.data.job_minutes, income: h.data.income }, limits) : []),
  ];
  const k = (x: { slot: string; code: string }) => `${x.slot}|${x.code}`;
  const want = new Map(flags.map((f) => [k(f), f]));
  const stale = (a.data ?? []).filter((x) => !want.has(k(x))).map((x) => x.id);
  if (stale.length) await db().from("data_alerts").delete().in("id", stale);
  const have = new Map((a.data ?? []).map((x) => [k(x), x]));
  const changed = flags.filter((f) => have.get(k(f))?.value !== f.value);
  if (!changed.length) return;
  const now = new Date().toISOString();
  const { error } = await db()
    .from("data_alerts")
    .upsert(
      changed.map((f) => ({ member_id: me.id, work_date: date, slot: f.slot, code: f.code, value: f.value, status: "待處理", handled_by_name: null, handled_at: null, is_test: me.is_test || settings.test_mode, updated_at: now })),
      { onConflict: "member_id,work_date,slot,code" },
    );
  if (error) throw error;
}

// 新手還在 20 天內才有獎金提醒；送出趟數才算，打開頁面不多查
async function noviceBonus(memberId: string, settings: Settings): Promise<NextBonus | null> {
  const ob = await getOnboarding(memberId);
  if (!ob || ob.prior_uber || !ob.registered_on) return null;
  const p = computeNovice({
    registeredOn: ob.registered_on,
    startTrips: ob.start_trips ?? 0,
    startAsOf: ob.start_as_of,
    reports: await getMyReports(memberId, ob.registered_on),
    today: taipeiToday(new Date()),
    days: settings.novice_days,
    target: settings.novice_target,
  });
  return p.status === "on_track" || p.status === "behind" ? nextNoviceBonus(p.done) : null;
}

// 慶祝畫面的名次行：有往前就說「升到第 N 名」
async function rankLine(
  me: { id: string; name: string; phone: string | null; group_no: number | null; competes: boolean; is_test: boolean },
  delta: number,
  rowsBefore: RankedRow[],
  date: string,
  settings: Settings,
): Promise<{ line: string | null; rankUp: boolean }> {
  // 開跑前（且不是測試中）：說清楚這趟算進新手、外送王還沒開始
  if (!settings.test_mode && date < settings.comp_start) {
    const start = dateParts(settings.comp_start).md;
    const ob = await getOnboarding(me.id);
    return { line: ob && !ob.prior_uber ? `已算進新手 80 趟，外送王 ${start} 開跑` : `外送王 ${start} 開跑，先暖身 🔥`, rankUp: false };
  }
  if (!me.competes) return { line: null, rankUp: false };
  if (isFrozen(new Date(), settings)) return { line: "蓋牌中，結業典禮見分曉 🙈", rankUp: false };

  let rows = await computeStandingsNow();
  let oldRank = rowsBefore.find((r) => r.member_id === me.id)?.rank ?? null;
  // 展示學員不在排行榜上：只在他自己的慶祝卡上算一次
  if (me.is_test) {
    const mine = (await getMyReports(me.id)).filter((r) => settings.test_mode || (r.report_date >= settings.comp_start && r.report_date <= settings.comp_end));
    const total = mine.reduce((s, r) => s + r.trips, 0);
    // 錄影用展示新手、老手：用假名次，慶祝卡才會跟首頁一致（不寫資料庫、不影響真實排行榜）
    const place = (t: number) => (isKeptDemo(me) ? demoLadder(me, t) : placeSelf(rows, me, t, new Date().toISOString()));
    oldRank = place(total - delta).find((r) => r.member_id === me.id)?.rank ?? null;
    rows = place(total);
  }
  const i = rows.findIndex((r) => r.member_id === me.id);
  if (i < 0 || rows[i].rank == null) return { line: null, rankUp: false };
  const rank = rows[i].rank!;
  const rankUp = oldRank == null || rank < oldRank;
  if (i === 0) return { line: rankUp ? "🏆 衝上第 1 名！保持住 👑" : "目前第 1 名！保持住 👑", rankUp };
  // 同分時先回報的贏，所以要多 1 趟才超車
  const gap = rows[i - 1].total - rows[i].total + 1;
  return { line: rankUp ? `🏆 升到第 ${rank} 名！離第 ${rows[i - 1].rank} 名還差 ${gap} 趟` : `目前第 ${rank} 名，離第 ${rows[i - 1].rank} 名還差 ${gap} 趟`, rankUp };
}
