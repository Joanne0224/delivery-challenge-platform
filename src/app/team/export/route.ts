import { NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/session";
import { can } from "@/lib/permissions";
import { getActiveSettings } from "@/lib/test-mode";
import { getGroups, groupLabel } from "@/lib/data";
import { loadTeam } from "@/lib/team";
import { taipeiToday } from "@/lib/uber-time";
import { hoursLabel } from "@/lib/hours";
import { featuresForAll } from "@/lib/features";

// 匯出組員進度（大隊長、管理員；規格書「匯出 Excel」）：CSV，Excel 直接打開（帶 BOM，中文不亂碼）
// ?group=N 只匯一組，不給就是全體
export const dynamic = "force-dynamic";

const NOVICE: Record<string, string> = { done: "已完成", on_track: "跟得上", behind: "落後", expired: "已過截止日", not_registered: "還沒註冊 Uber" };

export async function GET(req: Request) {
  const me = await getCurrentMember().catch(() => null);
  if (!me || !can(me, "export_excel")) return new NextResponse("沒有權限", { status: 403 });
  const [settings, groups] = await Promise.all([getActiveSettings(), getGroups()]);
  const g = Number(new URL(req.url).searchParams.get("group"));
  const nos = groups.some((x) => x.no === g) ? [g] : groups.map((x) => x.no);
  const team = await loadTeam(nos, nos.length > 1, taipeiToday(new Date()));
  const extraOn = featuresForAll(settings).extra; // 補貼關著時不匯出補貼欄（2026/11/28）

  const head = [
    "組別", "姓名", "外送關懷長", "今天完成回報", "今天趟數", "今天外送收入", "本週趟數", "本週工時（小時）", `本週工時達標（≥${settings.weekly_hours_target}）`,
    "本週外送收入", ...(extraOn ? ["本週補貼（分配到本週）", "本週補貼補哪兩週", "補貼入帳總額（含只記金額）", "本週時薪（含補貼）"] : ["本週時薪"]), "本週平均每趟", "本週資料完整天數", "收入未填天數",
    "累計趟數", "新手 80 趟", "新手已完成趟數", "新手剩幾天",
  ];
  const rows = team
    .sort((a, b) => (a.group_no ?? 99) - (b.group_no ?? 99) || a.name.localeCompare(b.name, "zh-Hant"))
    .map((m) => [
      groupLabel(groups, m.group_no).group,
      m.name,
      m.isLeader ? "是" : "",
      m.reportedToday ? "是" : "否",
      m.todayTrips,
      m.todayIncome ?? "",
      m.weekTrips,
      hoursLabel(m.weekMinutes),
      m.weekMinutes >= settings.weekly_hours_target * 60 ? "是" : "否",
      m.earn.income,
      ...(extraOn ? [m.earn.extra, m.extraFor.replace(/補 /g, ""), m.extraTotal] : []),
      m.earn.rate ?? (m.earn.rateShort ? "—（外送時間未滿 30 分鐘）" : ""),
      m.earn.perTrip ?? "",
      `${m.earn.completeDays}/${m.earn.workDays}`,
      m.earn.missing.length,
      m.totalTrips,
      !m.setupDone ? "還沒做首次設定" : m.novice ? NOVICE[m.novice.status] : "之前註冊過",
      m.novice && m.novice.status !== "not_registered" ? m.novice.done : "",
      m.novice && (m.novice.status === "on_track" || m.novice.status === "behind") ? m.novice.daysLeft : "",
    ]);
  const csv = "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const name = `外送王組員進度_${nos.length === 1 ? groupLabel(groups, nos[0]).group : "全體"}_${taipeiToday(new Date())}.csv`;
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
}

function cell(v: string | number) {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
