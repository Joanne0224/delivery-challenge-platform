import { redirect } from "next/navigation";
import Link from "next/link";
import { requireMember } from "@/lib/session";
import { isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { getActiveSettings } from "@/lib/test-mode";
import { getGroups, getMyReports, getOnboarding, groupLabel } from "@/lib/data";
import { getExtraIncome, getWorkHours, hoursByDate } from "@/lib/work-hours";
import { coverOf, earliestCover } from "@/lib/subsidy";
import { ExtraIncome, type ExtraItem } from "./extra-income";
import { featuresFor } from "@/lib/features";
import { addDays, dateParts, formatDate, mondayOf, sheetDays, taipeiToday, uberWeekDays } from "@/lib/uber-time";
import { dayTotal, hoursLabel } from "@/lib/hours";
import { money, needsIncome, SHORT_RATE_NOTE, weekEarnings, type EarnDay } from "@/lib/earnings";
import { buildWeeks, clock, inCompetition } from "@/lib/home";
import { Card, CardTitle, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { BadgeShelf } from "@/components/badge-shelf";
import { hoursBadges, kingBadges, kingThresholds, nextBadge, noviceBadges } from "@/lib/badges";
import { computeNovice } from "@/lib/novice";

// 我的紀錄（2026/11/25 改版階段 2）：
// 開跑至今四格（總趟數、平均時薪、總工時、外送收入）→ 本週（三格＋每天長條圖＋每天明細，收入未填可以「去補」）
// → 🏅 我的徽章 → 過去的週（收起來，點開看每天）
export default async function RecordsPage() {
  const me = await requireMember();
  if (!isStudent(me)) redirect("/leaderboard");
  const onboarding = await getOnboarding(me.id);
  if (!onboarding) redirect("/setup");

  const now = new Date();
  const [settings, reports, groups] = await Promise.all([getActiveSettings(), getMyReports(me.id), getGroups()]);
  const { group, leader } = groupLabel(groups, me.group_no);
  const today = taipeiToday(now);
  const current = uberWeekDays(now, settings)[0].value;
  const first = mondayOf(settings.comp_start);
  const feat = featuresFor(settings, me); // 補貼關閉時不讀、不顯示，時薪照舊（2026/11/28）
  // 補貼算進補的那兩週（2026/11/28）：工時要讀到最早那筆補的週
  const extraRows = feat.extra ? await getExtraIncome([me.id]) : [];
  const hourRows = await getWorkHours([first, earliestCover(extraRows) ?? first].sort()[0], addDays(current, 6), [me.id]);
  const timeWord = feat.punch ? "外送時間" : "上線時間";
  const rateNote = feat.extra
    ? `時薪＝（外送收入＋分配到這週的補貼）÷ ${timeWord}，只算${timeWord}和收入都有填的日子；${timeWord}滿 30 分鐘才計算`
    : `時薪只算${timeWord}和收入都有填的日子；${timeWord}滿 30 分鐘才計算`;
  const hours = hoursByDate(hourRows);
  const weeks = buildWeeks({ compStart: settings.comp_start, compEnd: settings.comp_end, currentMonday: current, testing: settings.test_mode, today, reports, hours, subsidies: extraRows }).reverse();
  const tripsOn = (d: string) => reports.filter((r) => r.report_date === d).reduce((s, r) => s + r.trips, 0);
  const earnDay = (d: string): EarnDay => ({ date: d, trips: tripsOn(d), uber: hours[d]?.uber ?? 0, income: hours[d]?.income ?? null });
  const editable = new Set(sheetDays(now, settings).filter((d) => d.enabled).map((d) => d.value));
  const counts = (d: string) => inCompetition(d, settings.comp_start, settings.comp_end, settings.test_mode);

  const weekdays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // 開跑至今（11/24 起；測試中不分日期）
  const sinceDays: string[] = [];
  for (let d = settings.test_mode ? first : settings.comp_start; d <= today && d <= settings.comp_end; d = addDays(d, 1)) sinceDays.push(d);
  // 開跑至今平均時薪＝（外送收入＋分配到開跑後各週的補貼）÷ 外送時間（2026/11/28）；補開跑前、沒有外送時間的部分只記金額
  const sinceExtra = weeks.reduce((s, w) => s + w.extra, 0);
  const since = weekEarnings(sinceDays.map(earnDay), today, sinceExtra);
  const extraTotal = extraRows.reduce((s, x) => s + x.amount, 0);
  // 補貼可以填的日子：開跑日（測試中從第一週週一）到今天，不超過比賽最後一天；最後截止後只能看
  const extraOpen = now < new Date(settings.final_deadline);
  const extraDays = (monday: string) =>
    weekdays(monday)
      .filter((d) => d >= (settings.test_mode ? first : settings.comp_start) && d <= today && d <= settings.comp_end)
      .map((d) => ({ value: d, label: `${dateParts(d).md}${dateParts(d).wd}` }));
  const extraItems = (monday: string): ExtraItem[] =>
    extraRows.filter((x) => mondayOf(x.income_date) === monday).map((x) => ({ id: x.id, date: x.income_date, amount: x.amount, note: x.note, cover: coverOf(x) }));
  const total = reports.filter((r) => counts(r.report_date)).reduce((s, r) => s + r.trips, 0);
  const sinceMinutes = sinceDays.reduce((s, d) => s + dayTotal(hours[d]), 0);
  const sinceLabel = settings.test_mode ? "🧪 測試中（不分日期）" : `${dateParts(settings.comp_start).md} 開跑至今・算到 ${formatDate(sinceDays.at(-1) ?? today)}`;

  // 🏅 徽章
  const king = kingBadges(total, kingThresholds(settings.king_badge_thresholds));
  const nextKing = nextBadge(king);
  const novice = onboarding.prior_uber
    ? null
    : computeNovice({ registeredOn: onboarding.registered_on, startTrips: onboarding.start_trips ?? 0, startAsOf: onboarding.start_as_of, reports, today, days: settings.novice_days, target: settings.novice_target });
  const badgeSections = [
    { title: "👑 外送王累計", note: nextKing ? `${dateParts(settings.comp_start).md} 起累計 ${total} 趟・再 ${nextKing.gap} 趟拿「${nextKing.title}」` : `累計 ${total} 趟，全部解鎖！`, badges: king },
    ...(novice ? [{ title: `🛵 新手 ${settings.novice_target} 趟`, badges: noviceBadges(novice.done, settings.novice_target) }] : []),
    { title: "⏱️ 工時", note: "可以拿很多次，右上角是次數", badges: hoursBadges(Object.values(hours).map(dayTotal), weeks.map((w) => w.minutes), settings.daily_hours_target, settings.weekly_hours_target) },
  ];

  const [thisWeek, ...past] = weeks;
  const wd = (d: string) => dateParts(d).wd.replace(/[（）]/g, "");

  return (
    <>
      <AppHeader name={me.name} group={group} leader={leader} showAdmin={isAdmin(me)} team={teamNavLabel(me)} />
      <Page>
        <h1 className="text-2xl font-black">我的紀錄</h1>

        {/* 開跑至今 */}
        <Card>
          <p className="mb-2 text-sm font-extrabold text-ink/65">{sinceLabel}</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="總趟數" value={String(total)} unit="趟" tone="bg-peach" accent />
            <Stat label="平均時薪" value={since.rate == null ? "—" : money(since.rate)} note={since.rateShort ? SHORT_RATE_NOTE : undefined} tone="bg-[#DCEBFA]" />
            <Stat label="總工時" value={hoursLabel(sinceMinutes)} unit="小時" tone="bg-cream" />
            <Stat label="外送收入" value={money(since.income)} tone="bg-mint" />
          </div>
          {extraTotal > 0 && (
            <p className="mt-2 text-sm font-extrabold text-ink/70">
              💵 補貼入帳共 {money(extraTotal)}
              {since.extra > 0 && `，其中 ${money(since.extra)} 算進平均時薪`}
              {extraTotal > since.extra && <span className="block text-xs font-bold text-ink/55">{money(extraTotal - since.extra)} 補的是開跑前、或那週沒有外送時間，只記金額、不算時薪</span>}
            </p>
          )}
          <p className="mt-2 text-xs font-bold text-ink/50">平均{rateNote}</p>
        </Card>

        {/* 本週 */}
        {thisWeek && (
          <section className="rounded-[28px] bg-white p-4 shadow-[var(--shadow-soft)] ring-3 ring-fire md:p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-black">第 {thisWeek.no} 週</h2>
                <p className="text-sm font-bold text-ink/60">
                  {formatDate(thisWeek.monday)} – {formatDate(addDays(thisWeek.monday, 6))}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-fire px-3 py-1 text-sm font-black text-white">本週</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Stat label="趟" value={String(thisWeek.trips)} tone="bg-peach" small accent />
              <Stat label="工時" value={hoursLabel(thisWeek.minutes)} unit={`/${settings.weekly_hours_target}h`} tone="bg-cream" small />
              <Stat label={thisWeek.extra > 0 ? "時薪（含補貼）" : "時薪"} value={thisWeek.rate == null ? "—" : money(thisWeek.rate)} note={thisWeek.rateShort ? SHORT_RATE_NOTE : undefined} tone="bg-[#DCEBFA]" small />
            </div>
            {feat.extra && (
              <>
                <WeekMoney w={thisWeek} />
                <ExtraIncome items={extraItems(thisWeek.monday)} days={extraDays(thisWeek.monday)} readOnly={!extraOpen} />
              </>
            )}
            <WeekNotes w={thisWeek} novice={!!novice} rateNote={rateNote} />
            <WeekBars days={weekdays(thisWeek.monday)} tripsOn={tripsOn} today={today} wd={wd} counts={counts} />
            <DayList days={weekdays(thisWeek.monday)} earnDay={earnDay} hours={hours} today={today} editable={editable} wd={wd} />
          </section>
        )}

        <Card id="badges" className="scroll-mt-4">
          <CardTitle icon="🏅">我的徽章</CardTitle>
          <BadgeShelf sections={badgeSections} />
        </Card>

        {/* 過去的週：收起來，點開看每天 */}
        {past.map((w) => (
          <details key={w.monday} className="group rounded-[24px] bg-white shadow-[var(--shadow-soft)]">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-lg font-black">第 {w.no} 週</span>
                <span className="text-sm font-bold text-ink/55">{w.label}</span>
              </span>
              <span className="flex items-center gap-2 text-right">
                <span>
                  <span className="block font-game text-2xl font-bold text-fire-dark">{w.trips} 趟</span>
                  <span className="text-xs font-bold text-ink/60">
                    {hoursLabel(w.minutes)}h・{w.rate == null ? (w.rateShort ? "時薪 —（未滿 30 分）" : "—") : `${money(w.rate)}/時`}
                    {w.extra > 0 && "（含補貼）"}
                  </span>
                </span>
                <span className="text-xl font-black text-ink/40 transition group-open:rotate-90" aria-hidden>
                  ›
                </span>
              </span>
            </summary>
            <div className="px-4 pb-4">
              {feat.extra && (
                <>
                  <WeekMoney w={w} />
                  <ExtraIncome items={extraItems(w.monday)} days={extraDays(w.monday)} readOnly={!extraOpen} />
                </>
              )}
              <WeekNotes w={w} novice={!!novice} rateNote={rateNote} />
              <WeekBars days={weekdays(w.monday)} tripsOn={tripsOn} today={today} wd={wd} counts={counts} />
              <DayList days={weekdays(w.monday)} earnDay={earnDay} hours={hours} today={today} editable={editable} wd={wd} />
            </div>
          </details>
        ))}
      </Page>
    </>
  );
}

function Stat({ label, value, unit, tone, small, accent, note }: { label: string; value: string; unit?: string; tone: string; small?: boolean; accent?: boolean; note?: string }) {
  return (
    <div className={`rounded-2xl ${tone} ${small ? "px-1 py-2 text-center" : "px-3 py-2.5"}`}>
      {!small && <p className="text-sm font-extrabold text-ink/70">{label}</p>}
      <p className={`font-game font-bold leading-tight ${small ? "text-2xl" : "text-3xl"} ${accent ? "text-fire-dark" : ""}`}>
        {value}
        {unit && <span className="ml-0.5 text-sm text-ink/60">{unit}</span>}
      </p>
      {small && <p className="text-xs font-extrabold text-ink/65">{label}</p>}
      {note && <p className="mt-0.5 text-[11px] font-bold leading-tight text-ink/55">{note}</p>}
    </div>
  );
}

// 每天長條圖（2026/11/25 使用者定）：今天一律橘色，沒回報寫「今天」；過去 0 趟寫「休」；還沒到的空白；
// 開跑前（第一週的 11/23）淡灰色、上面寫「開跑前」（不算外送王）
function WeekBars({ days, tripsOn, today, wd, counts }: { days: string[]; tripsOn: (d: string) => number; today: string; wd: (d: string) => string; counts: (d: string) => boolean }) {
  const max = Math.max(1, ...days.map(tripsOn));
  return (
    <div className="mt-4 grid grid-cols-7 items-end gap-1.5" aria-label="每天趟數">
      {days.map((d) => {
        const n = tripsOn(d);
        const future = d > today;
        const isToday = d === today;
        const pre = !counts(d);
        const label = future ? "" : pre ? "開跑前" : n > 0 ? String(n) : isToday ? "今天" : "休";
        const bar = future ? "bg-ink/10" : pre ? "bg-ink/15" : isToday ? "bg-fire" : n > 0 ? "bg-gold" : "bg-ink/10";
        return (
          <div key={d} className="flex flex-col items-center gap-1">
            <span className={`whitespace-nowrap font-black ${pre ? "text-[10px] text-ink/45" : "text-xs"} ${!pre && !isToday && n === 0 ? "text-ink/40" : ""} ${isToday ? "text-fire-dark" : ""}`}>
              {pre && n > 0 ? `${label} ${n}` : label}
            </span>
            <span className={`w-full rounded-lg ${bar}`} style={{ height: n > 0 ? `${12 + (n / max) * 64}px` : isToday ? "10px" : "6px" }} />
            <span className={`text-xs font-bold ${isToday ? "text-fire-dark" : "text-ink/55"}`}>{wd(d)}</span>
          </div>
        );
      })}
    </div>
  );
}

// 每週收入（2026/11/27）：外送收入、補貼（分配到這週的，2026/11/28）、本週總收入
function WeekMoney({ w }: { w: { income: number | null; extra: number; extraFor: string } }) {
  const income = w.income ?? 0;
  return (
    <>
    <div className="mt-2 grid grid-cols-3 gap-2 rounded-2xl bg-mint px-2 py-2 text-center">
      <div>
        <p className="text-xs font-extrabold text-ink/65">外送收入</p>
        <p className="font-game text-lg font-bold">{w.income == null ? "—" : money(income)}</p>
      </div>
      <div>
        <p className="text-xs font-extrabold text-ink/65">補貼</p>
        <p className="font-game text-lg font-bold">{money(w.extra)}</p>
      </div>
      <div>
        <p className="text-xs font-extrabold text-ink/65">總收入</p>
        <p className="font-game text-lg font-bold text-[#23743F]">{money(income + w.extra)}</p>
      </div>
    </div>
    {w.extra > 0 && (
      <p className="mt-1 text-center text-xs font-bold text-ink/60">
        補貼 {money(w.extra)}（{w.extraFor}）
      </p>
    )}
    </>
  );
}

// 本週數字算到哪天、開跑前的趟數另計（2026/11/25）
function WeekNotes({ w, novice, rateNote }: { w: { preTrips: number; from: string; to: string; monday: string }; novice: boolean; rateNote: string }) {
  const pre = Array.from({ length: 7 }, (_, i) => addDays(w.monday, i)).filter((d) => d < w.from);
  return (
    <div className="mt-2 space-y-0.5 text-xs font-bold text-ink/55">
      {w.preTrips > 0 && (
        <p>
          {pre.map((d) => dateParts(d).md).join("、")} 開跑前 {w.preTrips} 趟另計，{novice ? "算在新手 80 趟" : "不算外送王"}
        </p>
      )}
      <p>
        趟數、工時、收入、時薪算 {dateParts(w.from).md}～{dateParts(w.to).md}
        {w.from > w.monday ? "（開跑後）" : ""}・{rateNote}
      </p>
    </div>
  );
}

// 每天明細：新的在上面；收入未填標出來，還能改的日子可以「去補」（打開首頁那天的工作卡）
function DayList({ days, earnDay, hours, today, editable, wd }: { days: string[]; earnDay: (d: string) => EarnDay; hours: Record<string, { uber: number; job: number; income?: number | null }>; today: string; editable: Set<string>; wd: (d: string) => string }) {
  const shown = days.filter((d) => d <= today && (earnDay(d).trips > 0 || hours[d])).reverse();
  if (!shown.length) return <p className="mt-3 rounded-2xl bg-bg px-4 py-3 text-center font-bold text-ink/60">這週還沒有紀錄</p>;
  return (
    <ul className="mt-3 divide-y divide-ink/8">
      {shown.map((d) => {
        const e = earnDay(d);
        const miss = needsIncome(e);
        const label = `${wd(d)} ${dateParts(d).md}`;
        const text = `${e.trips} 趟・${clock(dayTotal(hours[d]))}`;
        if (miss) {
          const body = (
            <>
              <span>{label}</span>
              <span>
                {e.trips} 趟・收入未填{editable.has(d) && <span className="ml-1 text-fire-dark">去補 ›</span>}
              </span>
            </>
          );
          return (
            <li key={d} className="py-1">
              {editable.has(d) ? (
                <Link prefetch={false} href={`/me?fill=${d}`} className="flex min-h-11 items-center justify-between rounded-xl bg-peach px-3 font-extrabold text-fire-dark">
                  {body}
                </Link>
              ) : (
                <p className="flex min-h-11 items-center justify-between rounded-xl bg-peach px-3 font-extrabold">{body}</p>
              )}
            </li>
          );
        }
        return (
          <li key={d} className="flex min-h-11 items-center justify-between px-1 font-bold">
            <span>{label}</span>
            <span>
              {text}
              {e.income != null && <b className="ml-1">・{money(e.income)}</b>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
