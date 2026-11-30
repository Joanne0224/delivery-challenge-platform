"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNowMinute } from "@/lib/use-now";
import ReportSheet, { GOTO_HOURS_EVENT, type Day } from "./report-panel";
import { WorkHoursCard, type CardGuard, type DayExtra } from "./work-hours-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PunchCard } from "./punch-card";
import { isManual, type PunchSession } from "@/lib/punch";
import type { Features } from "@/lib/features";
import { WeekendNudge } from "./weekend-nudge";
import { BadgeOwner } from "@/components/badge-seen";
import { useSubmitQueue } from "./use-submit";
import type { AlertLimits } from "@/lib/anomaly";
import { parseIncome } from "@/lib/earnings";
import { parseHM } from "@/lib/hours";
import type { Celebrate, HoursPayload, ReportPayload } from "@/lib/submit-types";
import { RiderIcon } from "@/components/rider-icon";
import { addDays, deadlineParts, remainText } from "@/lib/uber-time";
import { dayTotal, hoursLabel, type DayHours } from "@/lib/hours";
import { hourlyRate, money, rateTooShort, SHORT_RATE_NOTE } from "@/lib/earnings";
import { clock, riderPosition, type WeekSummary } from "@/lib/home";

export type HeroStanding = { rank: number | null; toPass: number | null; aheadRank: number | null; qualified: boolean } | null;

type Props = {
  memberId: string;
  limits: AlertLimits;
  total: number; // 外送王累計
  weeks: WeekSummary[];
  countdown: number | null; // 開跑前：還有幾天
  frozen: boolean;
  standing: HeroStanding;
  weeklyTarget: number; // 小時
  dailyTarget: number; // 分鐘
  week: Day[];
  lateLabel: string | null;
  now: number; // 伺服器時間（毫秒）
  lateLockAt: string | null; // 上一週補填截止（只有還能補時才有）
  weekLockAt: string; // 這一週可回報到什麼時候
  reports: { report_date: string; slot: string; trips: number }[];
  hours: Record<string, DayHours>;
  sessions: PunchSession[]; // 打卡紀錄（上一週＋這一週，2026/11/27）
  extras: Record<string, DayExtra[]>; // 每天入帳的補貼（工作卡裡填，2026/11/28）
  extraFrom: string; // 補貼從哪天起可以填（開跑日）
  features: Features; // 打卡、補貼開關（2026/11/28）
  today: string;
  todayTrips: number;
  noviceTip: string | null;
  reminders: ReactNode;
  battle?: ReactNode; // 今日戰報精簡卡（卡牌選單上面）
  menu: ReactNode;
};

// 首頁（2026/11/23 改版）：主角區 → 三個小數字 → ＋回報一筆 → 提醒 → 今天工作卡 → 卡牌選單
export function HomeView(props: Props) {
  // 補填倒數每分鐘更新；過了週一中午 12:00，上一週的日子馬上變 🔒（不用重新整理），並請伺服器重抓一次
  const now = useNowMinute(props.now);
  const lateOpen = !!props.lateLockAt && now < Date.parse(props.lateLockAt);
  const router = useRouter();
  const wasOpen = useRef(lateOpen);
  useEffect(() => {
    if (wasOpen.current && !lateOpen) router.refresh();
    wasOpen.current = lateOpen;
  }, [lateOpen, router]);
  const week = useMemo(() => (lateOpen ? props.week : props.week.map((d) => (d.late && d.enabled ? { ...d, enabled: false } : d))), [props.week, lateOpen]);
  const p = { ...props, week, lateLabel: lateOpen ? props.lateLabel : null };
  const [sheet, setSheet] = useState(false);
  const closeSheet = useCallback(() => setSheet(false), []);
  const [party, setParty] = useState<Celebrate | null>(null);
  const queue = useSubmitQueue(p.memberId, setParty);

  // 暫存在手機的內容先顯示出來：回報面板標 ⏳，工作卡顯示剛填的數字
  const reportsView = useMemo(() => {
    const rows: { report_date: string; slot: string; trips: number; queued?: boolean }[] = [...p.reports];
    for (const it of queue.items) {
      if (it.kind !== "report" || it.failed) continue;
      const q = it.payload as ReportPayload;
      const i = rows.findIndex((r) => r.report_date === q.date && r.slot === q.slot);
      const row = { report_date: q.date, slot: q.slot, trips: q.trips ?? 0, queued: true };
      if (i >= 0) rows[i] = row;
      else rows.push(row);
    }
    return rows;
  }, [p.reports, queue.items]);
  const hoursView = useMemo(() => {
    const out = { ...p.hours };
    for (const it of queue.items) {
      if (it.kind !== "hours" || it.failed) continue;
      const h = it.payload as HoursPayload;
      out[h.date] = { uber: parseHM(h.uber_h, h.uber_m) ?? 0, job: parseHM(h.job_h, h.job_m) ?? 0, income: parseIncome(h.income) };
    }
    return out;
  }, [p.hours, queue.items]);
  // 週末還沒回報提醒：這個 Uber 週（不含上一週補填的日子）一趟都還沒回報、今天還能回報、已經開跑
  const thisWeek = p.week.filter((d) => !d.late).map((d) => d.value);
  const nudge = p.countdown == null && p.week.some((d) => d.isToday && d.enabled) && !reportsView.some((r) => r.trips > 0 && thisWeek.includes(r.report_date));
  const queuedHours = new Set(queue.items.filter((x) => x.kind === "hours" && !x.failed).map((x) => (x.payload as HoursPayload).date));
  const failed = queue.items.filter((x) => x.failed);

  const [weekIdx, setWeekIdx] = useState(p.weeks.length - 1);
  const shown = p.weeks[Math.min(weekIdx, p.weeks.length - 1)];
  const isCurrent = weekIdx >= p.weeks.length - 1;

  const enabled = p.week.filter((d) => d.enabled);
  const firstDate = enabled.some((d) => d.value === p.today) ? p.today : (enabled.at(-1)?.value ?? p.today);
  const [hoursDate, setHoursDate] = useState(firstDate);
  const saved = hoursView[hoursDate];
  const [hoursOpen, setHoursOpen] = useState(!p.hours[firstDate]);
  const [pickDay, setPickDay] = useState(false); // 「換一天」展開日期
  const [touched, setTouched] = useState(false); // 電腦版：沒填的工作卡先收成一行，點了才展開（手機、平板照舊展開）
  const hoursRef = useRef<HTMLDivElement>(null);
  // 換日期前：這天改過沒存，先問「這天還沒儲存，要先存嗎？」（2026/11/29）
  const guard = useRef<CardGuard | null>(null);
  const [askSwitch, setAskSwitch] = useState<string | null>(null);
  const pickHoursDate = (d: string) => {
    if (d === hoursDate) return;
    if (guard.current?.dirty) setAskSwitch(d);
    else setHoursDate(d);
  };

  const openHours = useCallback((d: string) => {
    setHoursDate(d);
    setHoursOpen(true);
    setPickDay(false);
    setTouched(true);
    setTimeout(() => {
      hoursRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      hoursRef.current?.querySelector<HTMLInputElement>("input[id^=income-]")?.focus({ preventScroll: true });
    }, 120);
  }, []);

  // 從「我的紀錄」點「去補」：/me?fill=日期 → 打開那天的工作卡，網址再改回 /me（不回伺服器）
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("fill");
    if (!d) return;
    window.history.replaceState(null, "", "/me");
    if (p.week.some((x) => x.value === d && x.enabled)) openHours(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ date: string }>).detail?.date;
      if (d) openHours(d);
    };
    window.addEventListener(GOTO_HOURS_EVENT, on);
    return () => window.removeEventListener(GOTO_HOURS_EVENT, on);
  }, [openHours]);

  const dayInfo = p.week.find((d) => d.value === hoursDate);
  const isTodayCard = hoursDate === p.today;
  const dateText = `${dayInfo?.md ?? ""}${dayInfo?.wd ?? ""}`;
  const dayText = isTodayCard ? "今天" : dateText;
  const rate = saved ? hourlyRate(saved.income, saved.uber) : null;
  const quietBtn = "min-h-11 shrink-0 rounded-full bg-bg px-3 text-sm font-bold text-ink/75";
  const autoFold = !saved && !touched;
  // 上面已經有黃色「今天工作卡還沒填」提醒時，不用再多一行
  const hasTodayReminder = isTodayCard && p.todayTrips > 0;

  return (
    <BadgeOwner.Provider value={p.memberId}>
    <div className="space-y-4 lg:mx-auto lg:max-w-[1200px] lg:space-y-5">
      {/* 手機、平板單欄；電腦（lg）左邊主角區，右邊由上到下：回報一筆、三個小數字、提醒、今天工作卡 */}
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
      <Hero {...p} shown={shown} isCurrent={isCurrent} canPrev={weekIdx > 0} canNext={!isCurrent} onPrev={() => setWeekIdx((i) => Math.max(0, i - 1))} onNext={() => setWeekIdx((i) => Math.min(p.weeks.length - 1, i + 1))} />

      <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        {/* 本週收入＝外送收入＋分配到這週的補貼（2026/11/28 補貼算進補的那兩週），有補貼才標「含補貼」 */}
        {shown.income == null && !shown.extra ? (
          <MiniStat bg="bg-mint" tone="text-[#23743F]" label={isCurrent ? "本週收入" : "那週收入"} value="還沒填" />
        ) : (
          <MiniStat bg="bg-mint" tone="text-[#23743F]" label={isCurrent ? "本週收入" : "那週收入"} prefix="$" value={((shown.income ?? 0) + shown.extra).toLocaleString("en-US")} note={shown.extra > 0 ? "含補貼" : undefined} />
        )}
        {shown.rate == null ? (
          <MiniStat bg="bg-peach" tone="text-fire-dark" label="時薪" value="—" note={shown.rateShort ? SHORT_RATE_NOTE : undefined} />
        ) : (
          <MiniStat bg="bg-peach" tone="text-fire-dark" label="時薪" prefix="$" value={shown.rate.toLocaleString("en-US")} note={shown.extra > 0 ? "含補貼" : undefined} />
        )}
        <MiniStat bg="bg-mist" tone="text-[#1F5E9E]" label={isCurrent ? "本週工時" : "那週工時"} value={hoursLabel(shown.minutes)} suffix={`/ ${p.weeklyTarget} 小時`} />
      </div>

      <div data-help-video="report" className="lg:order-first">
        <button type="button" data-fab-avoid disabled={!enabled.length} onClick={() => setSheet(true)} className="btn-3d min-h-16 w-full rounded-full bg-fire text-2xl font-black text-white disabled:opacity-50 disabled:shadow-none md:min-h-[68px] md:text-[26px] lg:min-h-[72px] lg:text-[28px]">
          ＋ 回報一筆
        </button>
        <p className="mt-2.5 text-center text-sm font-bold text-ink/70 md:text-base">{enabled.length ? `今天已回報 ${p.todayTrips} 趟` : "目前沒有可以回報的日期"}</p>
        <DeadlineLine now={now} lateLockAt={lateOpen ? props.lateLockAt : null} weekLockAt={props.weekLockAt} onOpen={() => setSheet(true)} />
      </div>

      {/* 🛵 打卡計工時（2026/11/27） */}
      {p.features.punch && <PunchCard
        sessions={p.sessions}
        queued={queue.items}
        now={now}
        today={p.today}
        editable={enabled.map((d) => d.value)}
        canStart={enabled.some((d) => d.value === p.today)}
        uberOf={(d) => hoursView[d]?.uber ?? 0}
        send={queue.send}
      />}

      {queue.waiting > 0 && (
        <div role="status" className="rounded-[18px] bg-gold px-4 py-3 font-extrabold text-ink">
          <p>⏳ 有 {queue.waiting} 筆等待送出</p>
          <p className="mt-0.5 text-sm font-bold">網路不穩，已幫你暫存，恢復後會自動送出</p>
        </div>
      )}
      {failed.map((x) => (
        <div key={x.id} role="alert" className="rounded-[18px] bg-[#FFE4E0] px-4 py-3 font-bold text-[#8F2C20]">
          <p className="font-extrabold">「{x.label}」沒有送出</p>
          <p className="mt-0.5 text-sm">{x.failed}</p>
          <button type="button" onClick={() => queue.dismiss(x.id)} className="mt-2 min-h-11 rounded-full bg-white px-4 text-sm font-extrabold text-ink">
            知道了
          </button>
        </div>
      ))}

      {p.reminders}

      {enabled.length > 0 && (
        <div ref={hoursRef} data-help-video="hours,punch,extra" className="scroll-mt-4 space-y-2">
          {saved && !hoursOpen ? (
            <button type="button" onClick={() => setHoursOpen(true)} className="flex min-h-14 w-full items-center justify-between gap-2 rounded-[22px] bg-white px-4 py-2 text-left shadow-[var(--shadow-soft)] md:min-h-16 md:px-5">
              <span className="font-extrabold md:text-lg">
                {dayText}工作 <span className="text-[#23743F]">✓</span> {clock(dayTotal(saved))}
                {saved.income != null && `・${money(saved.income)}`}
                {rate != null && `・${money(rate)}/時`}
                {rate == null && saved.income != null && rateTooShort(saved.uber) && <span className="text-sm text-ink/60">・時薪 —（{SHORT_RATE_NOTE}）</span>}
              </span>
              <span className="text-xl font-black text-ink/50" aria-hidden>
                ›
              </span>
            </button>
          ) : (
            <>
            {autoFold && !hasTodayReminder && (
              <button type="button" onClick={() => setTouched(true)} className="hidden min-h-16 w-full items-center justify-between gap-2 rounded-[22px] bg-white px-5 py-2 text-left text-lg font-extrabold shadow-[var(--shadow-soft)] lg:flex">
                <span>{dayText}工作卡還沒填</span>
                <span className="shrink-0 text-fire-dark">去填 ›</span>
              </button>
            )}
            <div className={autoFold ? "lg:hidden" : ""}>
            <WorkHoursCard
              key={hoursDate}
              date={hoursDate}
              title={`${isTodayCard ? "今天工作卡" : "補填工作卡"}・${dateText}`}
              day={isTodayCard ? "今天" : "這天"}
              saved={saved}
              punch={p.features.punch}
              manual={p.features.punch && isManual(p.sessions, hoursDate, saved?.uber)}
              running={p.features.punch && p.sessions.some((x) => !x.ended_at && x.work_date === hoursDate)}
              extras={p.features.extra && hoursDate >= p.extraFrom ? (p.extras[hoursDate] ?? []) : null}
              yesterdayJob={hoursView[addDays(hoursDate, -1)]?.job}
              target={p.dailyTarget}
              send={queue.send}
              limits={p.limits}
              queued={queuedHours.has(hoursDate)}
              guard={guard}
              aside={
                <span className="flex shrink-0 gap-1.5">
                  {/* 只有一天可以填就不出現；要補填別天才點開 */}
                  {enabled.length > 1 && (
                    <button type="button" aria-expanded={pickDay} onClick={() => setPickDay((v) => !v)} className={pickDay ? `${quietBtn} bg-ink text-white` : quietBtn}>
                      {pickDay ? "收起日期" : "換一天"}
                    </button>
                  )}
                  {saved && (
                    <button type="button" onClick={() => setHoursOpen(false)} className={quietBtn}>
                      收起
                    </button>
                  )}
                </span>
              }
              picker={
                pickDay ? (
                  <DayPicker
                    days={enabled}
                    current={hoursDate}
                    filled={(d) => !!hoursView[d]}
                    lateLabel={p.lateLabel}
                    onPick={pickHoursDate}
                  />
                ) : null
              }
            />
            </div>
            </>
          )}
        </div>
      )}
      </div>
      </div>

      {p.battle}
      {p.menu}

      <ConfirmDialog
        open={askSwitch != null}
        icon="💾"
        title="這天還沒儲存，要先存嗎？"
        confirmText="儲存再換"
        altText="不存，直接換"
        cancelText="取消"
        onConfirm={() => {
          const d = askSwitch;
          setAskSwitch(null);
          if (d) guard.current?.saveThen(() => setHoursDate(d));
        }}
        onAlt={() => {
          const d = askSwitch;
          setAskSwitch(null);
          if (d) setHoursDate(d);
        }}
        onCancel={() => setAskSwitch(null)}
      >
        {dayText === "今天" ? "今天" : dateText}改過的數字還沒存，直接換會不見。
      </ConfirmDialog>

      <WeekendNudge now={now} today={p.today} show={nudge} onReport={() => setSheet(true)} />
      <ReportSheet open={sheet} onClose={closeSheet} week={p.week} now={now} lateLockAt={lateOpen ? props.lateLockAt : null} reports={reportsView} hours={hoursView} noviceTip={p.noviceTip} onFillHours={openHours} send={queue.send} limits={p.limits} party={party} setParty={setParty} />
    </div>
    </BadgeOwner.Provider>
  );
}

// 回報按鈕下面一行（2026/11/24）：平常「這週可回報到 11/30（一）中午 12:00 前」；週一 04:00～12:00 換成補填倒數
// 工作卡「換一天」（2026/11/29）：點日期只換工作卡、日期列一直留著，方便一次補完一整週；再按「收起日期」才收。
// 列出所有可以填的日子：這一週到今天；週一 04:00～12:00 補填期間，上一週還沒鎖的日子另外一排。填過的 ✓，還沒填的標「還沒填」
function DayPicker({ days, current, filled, lateLabel, onPick }: { days: Day[]; current: string; filled: (d: string) => boolean; lateLabel: string | null; onPick: (d: string) => void }) {
  const rows = [
    { key: "late", label: `⏰ 上一週${lateLabel ? `・${lateLabel}` : ""}`, items: days.filter((d) => d.late) },
    { key: "now", label: "這一週", items: days.filter((d) => !d.late) },
  ].filter((r) => r.items.length);
  const missing = days.filter((d) => !filled(d.value)).length;
  return (
    <div className="mb-3 space-y-2.5 rounded-[18px] bg-bg/70 p-3">
      <p className="text-sm font-bold text-ink/75">
        點日期切換，填好一天再點下一天
        {missing > 0 ? <span className="font-extrabold text-ink">・還有 {missing} 天沒填</span> : <span className="font-extrabold text-[#23743F]">・都填好了 ✓</span>}
      </p>
      {rows.map((r) => (
        <div key={r.key}>
          {rows.length > 1 && <p className="mb-1 text-xs font-extrabold text-ink/70 md:text-sm">{r.label}</p>}
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {r.items.map((d) => {
              const on = d.value === current;
              const ok = filled(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${d.isToday ? "今天" : `${d.md}${d.wd}`}${ok ? "，已填" : "，還沒填"}`}
                  onClick={() => onPick(d.value)}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-[14px] px-1 py-1 leading-tight ${
                    on ? "bg-fire text-white" : ok ? "bg-white text-ink" : "border-2 border-dashed border-ink/25 bg-white text-ink"
                  }`}
                >
                  <span className="whitespace-nowrap text-[13px] font-extrabold min-[400px]:text-sm">{d.isToday ? "今天" : `${d.md} ${d.wd.replace(/[（）()]/g, "")}`}</span>
                  <span className={`text-xs font-bold ${on ? "text-white" : ok ? "text-[#23743F]" : "text-ink/60"}`}>{ok ? "✓ 已填" : "還沒填"}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function DeadlineLine({ now, lateLockAt, weekLockAt, onOpen }: { now: number; lateLockAt: string | null; weekLockAt: string; onOpen: () => void }) {
  if (lateLockAt) {
    const { time } = deadlineParts(new Date(lateLockAt));
    return (
      <button type="button" onClick={onOpen} className="mx-auto mt-1.5 flex min-h-11 items-center rounded-full bg-gold px-4 text-sm font-extrabold text-ink md:text-base">
        ⏰ 上一週還能補，還剩 {remainText(Date.parse(lateLockAt) - now)}（{time} 截止）›
      </button>
    );
  }
  if (now >= Date.parse(weekLockAt)) return null;
  const d = deadlineParts(new Date(weekLockAt));
  return (
    <p className="mt-1 text-center text-sm font-bold text-ink/70 md:text-base">
      這週可回報到 {d.date}
      {d.time} 前
    </p>
  );
}

// 小數字卡：標籤 15px、數字 28px 起跳；「$」和「/ 40 小時」放小一點，一萬多的收入在手機上也排得下
// 工時數字較長（例 38.5）時，「/ 40 小時」自動換到數字下面，不超出卡片
function MiniStat({ bg, tone, label, value, prefix, suffix, note }: { bg: string; tone: string; label: string; value: string; prefix?: string; suffix?: string; note?: string }) {
  return (
    <div data-mini className={`flex min-h-[104px] flex-col items-center justify-center rounded-[20px] ${bg} px-1 py-3 text-center md:min-h-[112px] lg:min-h-[116px] lg:rounded-[24px] lg:px-2`}>
      <p className={`text-[15px] font-extrabold ${tone} md:text-base lg:text-lg`}>{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline justify-center gap-x-1 font-game text-[28px] font-bold leading-none tracking-tight text-ink md:mt-1.5 md:text-[32px] lg:text-[36px]">
        <span className="whitespace-nowrap">
          {prefix && <span className="text-base lg:text-xl">{prefix}</span>}
          {value}
        </span>
        {suffix && <span className="whitespace-nowrap text-[15px] leading-tight tracking-normal md:text-base lg:text-lg">{suffix}</span>}
      </p>
      {note && <p className="mt-1 text-xs font-bold text-ink/60">{note}</p>}
    </div>
  );
}

function Hero({
  total,
  countdown,
  frozen,
  standing,
  shown,
  isCurrent,
  canPrev,
  canNext,
  onPrev,
  onNext,
  lateLabel,
}: Props & { shown: WeekSummary; isCurrent: boolean; canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void }) {
  const rank = standing?.rank ?? null;
  const rankText = frozen ? "蓋牌中" : rank ? `目前第 ${rank} 名` : "回報後就有名次";
  const pill = frozen
    ? "🙈 蓋牌中，結業典禮見分曉"
    : countdown != null && countdown > 0
      ? `🏁 ${countdown} 天後開跑，先暖身！`
      : !standing
        ? "🔥 每天一趟，越跑越近"
        : rank == null
          ? "🔥 回報第一趟就上榜！"
          : rank === 1
            ? "👑 目前第 1 名，保持住！"
            : `🔥 再 ${standing.toPass} 趟就超過第 ${standing.aheadRank} 名！`;
  const pos = riderPosition(total, frozen ? null : (standing?.toPass ?? null));
  const showSign = !frozen && standing?.aheadRank != null;

  return (
    <section className="dawn relative overflow-hidden rounded-[28px] px-4 pb-5 pt-3 text-white shadow-[var(--shadow-soft)] md:px-6 lg:pb-4">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onPrev} disabled={!canPrev} aria-label="看上一週" className="flex size-11 items-center justify-center rounded-full bg-white/25 text-2xl font-black disabled:opacity-30">
          ‹
        </button>
        <div className="text-center">
          <p className="title-glow text-base font-black md:text-lg lg:text-xl">
            第 {shown.no} 週・{shown.label}
          </p>
          {!isCurrent && <p className="text-xs font-extrabold md:text-sm">過去的週・只能看</p>}
          {isCurrent && lateLabel && <p className="text-xs font-extrabold md:text-sm">上一週{lateLabel}</p>}
        </div>
        <button type="button" onClick={onNext} disabled={!canNext} aria-label="看下一週" className="flex size-11 items-center justify-center rounded-full bg-white/25 text-2xl font-black disabled:opacity-30">
          ›
        </button>
      </div>

      <div className="mt-1 text-center lg:mt-0">
        <p className="title-glow text-sm font-extrabold md:text-base">外送王累計</p>
        <p className="title-glow font-game text-[72px] font-bold leading-none md:text-[84px] lg:text-[96px]">
          {total}
          <span className="ml-1 text-2xl md:text-[28px] lg:text-3xl">趟</span>
        </p>
        <Link prefetch={false} href="/leaderboard" className="title-glow mt-1 inline-flex min-h-11 items-center text-lg font-black md:text-xl lg:mt-0">
          {isCurrent ? "本週" : "那週"} {shown.trips} 趟・{rankText} ›
        </Link>
      </div>

      {/* 路：小騎士在上面、牌子在右邊，都留在路的上方，不蓋到字 */}
      <div className="relative mt-1 h-[78px] lg:mt-0" aria-hidden>
        <div className="hero-road absolute inset-x-0 bottom-0 h-5 rounded-full" />
        <div className="absolute bottom-3 -translate-x-1/2" style={{ left: `${pos}%` }}>
          <RiderIcon still className="size-14" />
        </div>
        {showSign && (
          <div className="absolute bottom-5 right-1 flex flex-col items-center">
            <span className="whitespace-nowrap rounded-lg bg-white px-2 py-1 text-sm font-black text-fire-dark md:text-base">第 {standing!.aheadRank} 名</span>
            <span className="h-3 w-1 bg-white" />
          </div>
        )}
      </div>

      <p className="mx-auto mt-3 w-fit max-w-full rounded-full bg-white px-4 py-2 text-center text-[17px] font-black text-fire-dark md:px-6 md:text-xl">{pill}</p>
    </section>
  );
}
