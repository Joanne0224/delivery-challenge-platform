import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { requireMember } from "@/lib/session";
import { can, isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { OverviewSwitch } from "@/components/overview-switch";
import { BadgeCatchUp } from "@/components/badge-catch-up";
import { BattleMini } from "@/components/battle-card";
import { freezeBattle, loadBattle } from "@/lib/battle-data";
import { seesLiveWhenFrozen } from "@/lib/permissions";
import { earnedAsNew, hoursBadges, kingBadges, kingThresholds, noviceBadges } from "@/lib/badges";
import { dayTotal } from "@/lib/hours";
import { getActiveSettings } from "@/lib/test-mode";
import { getGroups, getMyReports, getOnboarding, getStandings, groupLabel } from "@/lib/data";
import { computeNovice } from "@/lib/novice";
import { addDays, dateParts, diffDays, editDeadline, formatDateTime, isFrozen, mondayOf, sheetDays, taipeiToday } from "@/lib/uber-time";
import { Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { QAlert, QBook, QChart, QEye, QFlag, QGear, QPeople, QTools, QTrophy } from "@/components/q-icons";
import { closeStaleSessions, getExtraIncome, getSessions, getWorkHours, hoursByDate } from "@/lib/work-hours";
import { coverOf, earliestCover } from "@/lib/subsidy";
import type { DayExtra } from "./work-hours-card";
import { sessionCap } from "@/lib/punch";
import { featuresFor } from "@/lib/features";
import { money, needsIncome, type EarnDay } from "@/lib/earnings";
import { myStanding } from "@/lib/standings";
import { buildWeeks, demoLadder, nextNoviceBonus, placeSelf } from "@/lib/home";
import { isKeptDemo } from "@/lib/demo-accounts";
import { normalizeLimits } from "@/lib/anomaly";
import { IncomeReminder, TodayCardReminder } from "./income-reminder";
import { HomeView, type HeroStanding } from "./home-view";
import { ViewAsCard } from "../view-as/card";
import { db } from "@/lib/supabase";

export default async function MePage() {
  const me = await requireMember();
  if (!isStudent(me)) redirect(can(me, "manage_members") ? "/admin" : teamNavLabel(me) ? "/team" : "/leaderboard");
  const onboarding = await getOnboarding(me.id);
  if (!onboarding) redirect("/setup");

  const now = new Date();
  const [settings, reports, groups] = await Promise.all([getActiveSettings(), getMyReports(me.id), getGroups()]);
  const today = taipeiToday(now);
  const { group, leader } = groupLabel(groups, me.group_no);

  // 外送王累計（11/24 起；測試中不分日期都算）
  const testing = settings.test_mode;
  const counted = reports.filter((r) => testing || (r.report_date >= settings.comp_start && r.report_date <= settings.comp_end));
  const myTotal = counted.reduce((s, r) => s + r.trips, 0);
  const frozen = isFrozen(now, settings);

  // 名次：蓋牌時不顯示；展示學員不上排行榜，只在他自己的畫面上算一次（錄影用）
  let standing: HeroStanding = null;
  if (!frozen && me.competes) {
    const { rows } = await getStandings();
    const lastAt = counted.map((r) => r.updated_at).sort().at(-1) ?? null;
    // 錄影用展示新手、老手：只在自己畫面上用假名次（不寫資料庫、不影響真實排行榜）
    const list = isKeptDemo(me) ? demoLadder(me, myTotal) : me.is_test ? placeSelf(rows, me, myTotal, lastAt) : rows;
    const s = myStanding(list, me.id, settings.finalist_count);
    if (s.kind === "in") standing = { rank: s.rank, toPass: s.toPassAhead, aheadRank: s.rank && s.rank > 1 ? s.rank - 1 : null, qualified: s.qualified };
  }

  // 回報面板日期列：上一週七天＋這個 Uber 週七天（2026/11/24）；上一週週一 04:00～12:00 可補，過了加 🔒 只能看；未來的也加 🔒
  const week = sheetDays(now, settings).map((d) => ({ ...d, ...dateParts(d.value), future: d.value > today }));
  const thisWeek = week.filter((d) => !d.late);
  const enabled = week.filter((d) => d.enabled).map((d) => d.value);
  const lateDeadline = week.some((d) => d.late && d.enabled) ? editDeadline(week[0].value, settings) : null;
  const weekDeadline = editDeadline(thisWeek[0].value, settings);
  const shownDates = week.map((d) => d.value);

  // 工時：開跑那週起（看過去的週要用），另含日期列前一天（「同昨天」用）；一個人最多約 60 筆
  const firstMonday = mondayOf(settings.comp_start);
  const feat = featuresFor(settings, me);
  // 補貼關閉時：不讀、不算（時薪、本週收入照舊）；開著時工時要讀到補貼補的那幾週（2026/11/28）
  const extraRows = feat.extra ? await getExtraIncome([me.id]) : [];
  const hoursFrom = [firstMonday, addDays(week[0].value, -1), earliestCover(extraRows) ?? firstMonday].sort()[0];
  const lastDay = week[week.length - 1].value;
  const loadHours = () => Promise.all([getWorkHours(hoursFrom, lastDay, [me.id]), getSessions(week[0].value, lastDay, me.id)]);
  let [hourRows, sessions] = await loadHours();
  // 🛵 打卡忘了收工、已經過了隔天 04:00：停在 04:00（只有真的過了時間才寫資料庫），再重讀一次
  const open = sessions.find((x) => !x.ended_at);
  if (open && now.getTime() >= sessionCap(open.work_date) && (await closeStaleSessions(me.id, settings, now))) [hourRows, sessions] = await loadHours();
  const hours = hoursByDate(hourRows);
  const extrasByDate: Record<string, DayExtra[]> = {};
  for (const x of extraRows) (extrasByDate[x.income_date] ??= []).push({ id: x.id, amount: x.amount, note: x.note, cover_from: coverOf(x) });
  const weeks = buildWeeks({ compStart: settings.comp_start, compEnd: settings.comp_end, currentMonday: thisWeek[0].value, testing, today, reports, hours, subsidies: extraRows });

  const tripsOn = (d: string) => reports.filter((r) => r.report_date === d).reduce((s, r) => s + r.trips, 0);
  const earnDay = (d: string): EarnDay => ({ date: d, trips: tripsOn(d), uber: hours[d]?.uber ?? 0, income: hours[d]?.income ?? null });
  const yesterday = addDays(today, -1);
  const remindYesterday = enabled.includes(yesterday) && needsIncome(earnDay(yesterday));
  const remindToday = enabled.includes(today) && needsIncome(earnDay(today));

  const novice = onboarding.prior_uber
    ? null
    : computeNovice({
        registeredOn: onboarding.registered_on,
        startTrips: onboarding.start_trips ?? 0,
        startAsOf: onboarding.start_as_of,
        reports,
        today,
        days: settings.novice_days,
        target: settings.novice_target,
      });
  const noviceActive = novice?.status === "on_track" || novice?.status === "behind";
  const bonus = novice && noviceActive ? nextNoviceBonus(novice.done) : null;

  // 🎉 補發慶祝（2026/11/25）：已經拿到的徽章（每套各自算「再 N 趟拿下一枚」），手機上沒看過的才跳
  const earnedBadges = [
    ...(novice ? earnedAsNew(noviceBadges(novice.done, settings.novice_target)) : []),
    ...earnedAsNew(kingBadges(myTotal, kingThresholds(settings.king_badge_thresholds))),
    ...earnedAsNew(hoursBadges(Object.values(hours).map(dayTotal), weeks.map((w) => w.minutes), settings.daily_hours_target, settings.weekly_hours_target)),
  ];
  // 📣 今日戰報精簡卡（全站共用暫存 60 秒）；蓋牌中只留回報人數（看即時名次的人除外）
  const battleRaw = await loadBattle(today);
  const battle = frozen && !seesLiveWhenFrozen(me) ? freezeBattle(battleRaw) : battleRaw;
  const rankCard = frozen ? "蓋牌中" : standing?.rank ? `第 ${standing.rank} 名${standing.qualified ? "・入圍中" : ""}` : "回報後上榜";
  const menu: { href: string; icon: ReactNode; title: string; sub: string; help?: string }[] = [];
  if (novice) {
    menu.push({
      href: "/novice",
      icon: <QFlag />,
      title: `新手 ${settings.novice_target} 趟`,
      sub: novice.status === "not_registered" ? "還沒註冊" : bonus ? `${novice.done}/${settings.novice_target}・再 ${bonus.gap} 趟拿 ${money(bonus.amount)}` : `${novice.done}/${settings.novice_target}`,
    });
  }
  menu.push({ href: "/leaderboard", icon: <QTrophy />, title: "排行榜", sub: rankCard });
  menu.push({ href: "/records", icon: <QBook />, title: "我的紀錄", sub: "每週歷程" });
  menu.push({ href: "/setup", icon: <QGear />, title: "我的設定", sub: onboarding.prior_uber ? "之前註冊過" : onboarding.registered_on ? "新手" : "還沒註冊", help: "setup" });
  if (can(me, "view_group_details")) menu.push({ href: "/team", icon: <QPeople />, title: "我的組員", sub: "今天誰還沒回報" });
  if (can(me, "view_all_details")) {
    menu.push({ href: "/team", icon: <QChart />, title: "各組總覽", sub: "全部八組" });
    menu.push({ href: "/alerts", icon: <QAlert />, title: "異常清單", sub: "數字太誇張的回報" });
  }
  if (isAdmin(me)) menu.push({ href: "/admin", icon: <QTools />, title: "管理", sub: "名單、公告、設定" });
  // 管理員首頁的「看學員」卡：打名字直接看（只有管理員才多這一次名單查詢）
  const viewPeople = isAdmin(me)
    ? ((await db().from("members").select("id, name, group_no, is_test").is("left_at", null).contains("roles", ["學員"]).order("name")).data ?? [])
        .filter((m) => m.id !== me.id)
        .map((m) => ({ id: m.id as string, name: m.name as string, group: groupLabel(groups, m.group_no).group, test: m.is_test as boolean }))
    : null;

  return (
    <>
      <AppHeader name={me.name} group={group} leader={leader} active="report" showAdmin={isAdmin(me)} team={teamNavLabel(me)} />
      <Page wide>
        {can(me, "view_all_details") && <OverviewSwitch active="me" />}
        {earnedBadges.length > 0 && <BadgeCatchUp memberId={me.id} earned={earnedBadges} />}
        <HomeView
          memberId={me.id}
          limits={normalizeLimits(settings.alert_limits)}
          total={myTotal}
          weeks={weeks}
          countdown={!testing && today < settings.comp_start ? diffDays(today, settings.comp_start) : null}
          frozen={frozen}
          standing={standing}
          weeklyTarget={settings.weekly_hours_target}
          dailyTarget={settings.daily_hours_target * 60}
          week={week}
          lateLabel={lateDeadline ? lateLabel(lateDeadline, today) : null}
          now={now.getTime()}
          lateLockAt={lateDeadline?.toISOString() ?? null}
          weekLockAt={weekDeadline.toISOString()}
          reports={reports.filter((r) => shownDates.includes(r.report_date)).map(({ report_date, slot, trips }) => ({ report_date, slot, trips }))}
          hours={hours}
          sessions={feat.punch ? sessions : []}
          features={feat}
          extras={extrasByDate}
          extraFrom={testing ? firstMonday : settings.comp_start}
          today={today}
          todayTrips={tripsOn(today)}
          noviceTip={novice && bonus ? `🎁 新手 ${novice.done} 趟・再 ${bonus.gap} 趟到下一個獎勵` : null}
          battle={<BattleMini b={battle} myGroup={me.group_no} />}
          reminders={
            remindToday || remindYesterday ? (
              <div className="space-y-2">
                {remindToday && <TodayCardReminder date={today} />}
                {remindYesterday && <IncomeReminder date={yesterday} />}
              </div>
            ) : null
          }
          menu={
            // 電腦一排 4 張；老手只有 3 張時一排 3 張，不留空位
            <nav aria-label="功能選單" className={`grid grid-cols-2 gap-3 lg:gap-4 ${menu.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              {menu.map((m) => (
                <Link key={m.title} prefetch={false} href={m.href} data-help-video={m.help} className="flex min-h-[132px] flex-col justify-between rounded-[22px] bg-white p-3.5 shadow-[var(--shadow-soft)] transition active:scale-[0.98] md:min-h-[140px] md:p-4 lg:min-h-[132px] lg:flex-row lg:items-center lg:justify-start lg:gap-3">
                  <span className="shrink-0 lg:[&>svg]:size-12">{m.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-lg font-black leading-tight md:text-xl">{m.title}</span>
                    <span className="mt-0.5 block text-[13px] font-bold leading-snug text-ink/70 md:text-sm">{m.sub}</span>
                  </span>
                </Link>
              ))}
              {viewPeople && <ViewAsCard people={viewPeople} icon={<QEye />} />}
            </nav>
          }
        />
      </Page>
    </>
  );
}

// 「補填到今天 12:00」（鎖的時間是今天就寫「今天」）
function lateLabel(deadline: Date, today: string): string {
  const [date, time] = formatDateTime(deadline).split(" ");
  return taipeiToday(deadline) === today ? `補填到今天 ${time}` : `補填到 ${date} ${time}`;
}
