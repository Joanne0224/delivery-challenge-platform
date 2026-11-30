"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button, Card, CardTitle, ErrorText, OkText } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Confetti } from "@/components/confetti";
import { NewBadges } from "@/components/new-badges";
import type { NewBadge } from "@/lib/badges";
import { formatMinutes, parseHM, splitMinutes, type DayHours } from "@/lib/hours";
import { hourlyRate, money, parseIncome, rateTooShort, SHORT_RATE_NOTE } from "@/lib/earnings";
import { coverOptions, defaultCoverFrom } from "@/lib/subsidy";
import { checkHours, type AlertLimits, type Flag } from "@/lib/anomaly";
import { queueKey } from "@/lib/offline-queue";
import { cleanDigits, selectAllOnFocus } from "@/lib/digits";
import { hoursSig, NO_ROW, type HoursPayload } from "@/lib/submit-types";
import type { SendResult } from "./use-submit";

// 換日期前問「這天還沒儲存，要先存嗎？」用（2026/11/29）：首頁拿這個問工作卡
export type CardGuard = {
  dirty: boolean; // 有改過、還沒存
  saveThen: (after: () => void) => boolean; // 存好（含慶祝卡關掉）再做 after；不能存（例：收入沒填）回 false、在卡片上顯示原因
};

// 這天入帳的一筆補貼；cover_from＝補的兩週的第一個週一（2026/11/28）
export type DayExtra = { id: number; amount: number; note: string; cover_from: string };

type Props = {
  date: string;
  title: string; // 「今天工作時數」或「補 11/20（五）的工作時數」
  day: string; // 「今天」或「這天」（時薪那行用）
  saved?: DayHours; // 這一天已存的
  punch?: boolean; // 打卡開著（關著時欄位叫「外送上線時間」、照抄 Uber App，2026/11/28）
  manual?: boolean; // 外送時間跟打卡加總不一樣（學員手動改過，2026/11/27）
  running?: boolean; // 這天有一段正在計時
  extras?: DayExtra[] | null; // 這天入帳的補貼；null＝這天不能填（開跑前）
  yesterdayJob?: number; // 前一天的本業時間（「同昨天」用）
  target: number; // 每天目標（分鐘）
  aside?: ReactNode; // 標題右邊（換一天、收起）
  picker?: ReactNode; // 標題下面（選要補填哪一天）
  send: (kind: "hours", key: string, label: string, payload: HoursPayload, known: string[]) => Promise<SendResult>;
  limits: AlertLimits;
  queued?: boolean; // 這天的內容暫存在手機、等網路恢復
  guard?: RefObject<CardGuard | null>;
};

const str = (n: number | undefined) => (n ? String(n) : "");
const DEFAULT_EXTRA_NOTE = "Uber 保障補貼";

// ⏱️ 今天工作時數（2026/11/21）：一天填一次、可改
// 2026/11/22 改成三格，依序 🛵 外送時間（2026/11/27 由「外送上線時間」改名：打卡加總，也可手動改）→ 💰 今天外送收入（必填，可以 0）→ 💼 本業時間
// 自動加總成「今天共 N 小時 M 分／目標 8 小時」與進度圈，有上線時間和收入就馬上算「今天時薪」；存檔後達到目標跳慶祝
export function WorkHoursCard({ date, title, day, saved, punch, manual, running, extras, yesterdayJob, target, aside, picker, send, limits, queued, guard }: Props) {
  const [state, setState] = useState<{ error?: string; ok?: string }>({});
  const [pending, setPending] = useState(false);
  const [askFlags, setAskFlags] = useState<Flag[] | null>(null);
  const u = splitMinutes(saved?.uber ?? 0);
  const j = splitMinutes(saved?.job ?? 0);
  const [uberH, setUberH] = useState(str(u.h));
  const [uberM, setUberM] = useState(str(u.m));
  const [jobH, setJobH] = useState(str(j.h));
  const [jobM, setJobM] = useState(str(j.m));
  const [incomeStr, setIncomeStr] = useState(saved?.income != null ? String(saved.income) : "");
  // 💵 補貼（2026/11/28）：一天一筆，平常收起來；不必填，空白不影響儲存
  const firstExtra = extras?.[0];
  const [extraOpen, setExtraOpen] = useState(!!firstExtra);
  const [extraStr, setExtraStr] = useState(firstExtra ? String(firstExtra.amount) : "");
  const [extraNote, setExtraNote] = useState(firstExtra?.note ?? DEFAULT_EXTRA_NOTE);
  const defaultCover = defaultCoverFrom(date);
  const [extraCover, setExtraCover] = useState(firstExtra?.cover_from ?? defaultCover);
  const [party, setParty] = useState<{ reached: number | null; badges: NewBadge[] } | null>(null);
  const [askZeroUber, setAskZeroUber] = useState(false);
  const uberRef = useRef<HTMLDivElement>(null);

  // 存好後伺服器回來的補貼（新編號、或在「我的紀錄」改過）：學員沒在改就跟著更新
  const extraSig = firstExtra ? `${firstExtra.id}|${firstExtra.amount}|${firstExtra.note}|${firstExtra.cover_from}` : "";
  const lastExtraSig = useRef(extraSig);
  useEffect(() => {
    if (extraSig === lastExtraSig.current) return;
    lastExtraSig.current = extraSig;
    setExtraStr(firstExtra ? String(firstExtra.amount) : "");
    setExtraNote(firstExtra?.note ?? DEFAULT_EXTRA_NOTE);
    setExtraCover(firstExtra?.cover_from ?? defaultCover);
    if (!firstExtra) setExtraOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraSig]);

  // 打卡收工後伺服器的外送時間變了：學員沒動過這兩格就跟著更新（動過的保留學員填的）
  const savedUber = useRef(saved?.uber ?? 0);
  useEffect(() => {
    const next = saved?.uber ?? 0;
    if (next === savedUber.current) return;
    const old = splitMinutes(savedUber.current);
    savedUber.current = next;
    if (uberH !== str(old.h) || uberM !== str(old.m)) return;
    const n = splitMinutes(next);
    setUberH(str(n.h));
    setUberM(str(n.m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved?.uber]);

  const uberName = punch ? "外送時間" : "外送上線時間";
  const uber = parseHM(uberH, uberM);
  const job = parseHM(jobH, jobM);
  const total = (uber ?? 0) + (job ?? 0);
  const income = parseIncome(incomeStr); // null＝還沒填
  const incomeOk = income != null && !Number.isNaN(income);
  const rate = incomeOk && uber != null ? hourlyRate(income, uber) : null;
  const extraAmt = parseIncome(extraStr);
  const extraBad = extraAmt != null && (Number.isNaN(extraAmt) || extraAmt < 1);
  const extraDirty =
    extras != null &&
    (extraAmt !== (firstExtra?.amount ?? null) ||
      (extraAmt != null && ((extraNote.trim() || DEFAULT_EXTRA_NOTE) !== (firstExtra?.note ?? DEFAULT_EXTRA_NOTE) || extraCover !== (firstExtra?.cover_from ?? defaultCover))));
  const covers = coverOptions(date);
  const dirty = uber !== (saved?.uber ?? 0) || job !== (saved?.job ?? 0) || income !== (saved?.income ?? null) || extraDirty;
  const reached = total >= target;
  const canSave = uber != null && job != null && incomeOk && !extraBad;
  const after = useRef<(() => void) | null>(null); // 存好要做的事（換日期）
  const runAfter = () => {
    const f = after.current;
    after.current = null;
    f?.();
  };
  useEffect(() => {
    if (!guard) return;
    guard.current = {
      dirty,
      saveThen: (fn) => {
        if (!canSave) {
          setState({ error: !incomeOk ? "這天的外送收入還沒填，填了才能儲存（沒收入請填 0）" : "數字有誤，改好才能儲存" });
          return false;
        }
        after.current = fn;
        trySave();
        return true;
      },
    };
    return () => {
      guard.current = null;
    };
  });

  async function submit() {
    setPending(true);
    setState({});
    const known = [saved && !queued ? hoursSig(saved.uber, saved.job, saved.income) : NO_ROW];
    const r = await send("hours", queueKey("hours", date), `${day}工作卡`, { date, uber_h: uberH, uber_m: uberM, job_h: jobH, job_m: jobM, income: incomeStr, ...(extras != null ? { extra_id: firstExtra?.id, extra_amount: extraStr, extra_note: extraNote, extra_cover: extraCover } : {}) }, known);
    setPending(false);
    if (r.type === "ok") {
      setState({ ok: r.state.ok });
      if (r.state.reached || r.state.badges?.length) setParty({ reached: r.state.reached ?? null, badges: r.state.badges ?? [] });
      else runAfter(); // 有慶祝卡就等它關掉再換日期
      return;
    }
    after.current = null; // 沒存成功就留在這天
    if (r.type === "rejected") setState({ error: r.error });
    else if (r.type === "auth") setState({ error: "登入過期了，請重新登入後再送一次（剛填的數字還在這裡）。" });
  }

  // 送出前檢查：有收入但外送時間是 0 先問要不要補填（2026/11/25）；再來超過門檻跳確認卡
  function trySave(skipZeroUber = false) {
    if (!skipZeroUber && incomeOk && income > 0 && !uber) {
      setAskZeroUber(true);
      return;
    }
    const flags = checkHours({ uber: uber ?? 0, job: job ?? 0, income: incomeOk ? income : null }, limits);
    if (flags.length) setAskFlags(flags);
    else void submit();
  }

  function sameAsYesterday() {
    const y = splitMinutes(yesterdayJob ?? 0);
    setJobH(str(y.h));
    setJobM(str(y.m));
  }

  return (
    <Card>
      <CardTitle icon="⏱️" aside={aside}>
        {title}
      </CardTitle>
      {picker}

      {/* 加總＋進度圈 */}
      <div className="mb-4 flex items-center gap-4 rounded-3xl bg-cream px-4 py-3">
        <Ring value={total} target={target} />
        <div className="min-w-0">
          <p className="text-lg font-extrabold">
            {day}共 <b className="font-game text-2xl">{formatMinutes(total)}</b>
          </p>
          <p className="text-sm font-bold text-ink/65">{reached ? "🎉 今天達標了！" : `目標 ${formatMinutes(target)}・還差 ${formatMinutes(target - total)}`}</p>
        </div>
      </div>

      {/* 填好上線時間和收入就馬上算（上線時間 0 不顯示） */}
      {rate != null && (
        <p className="animate-pop mb-4 rounded-3xl bg-gradient-to-r from-gold to-[#FFD27A] px-4 py-3 text-center text-lg font-black" aria-live="polite">
          {day}時薪 <b className="font-game text-3xl">{money(rate)}</b>／小時 🔥
        </p>
      )}
      {rate == null && incomeOk && uber != null && rateTooShort(uber) && (
        <p className="mb-4 rounded-3xl bg-bg px-4 py-3 text-center font-black" aria-live="polite">
          {day}時薪 <b className="font-game text-2xl">—</b>
          <span className="block text-sm font-bold text-ink/60">{SHORT_RATE_NOTE}</span>
        </p>
      )}

      <p className="mb-1.5 flex flex-wrap items-center gap-x-2 font-extrabold">
        🛵 {uberName}
        {manual && <span className="rounded-full bg-mist px-2 py-0.5 text-xs font-black text-ink/75">手動</span>}
        {running && <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-black">計時中</span>}
      </p>
      <div ref={uberRef}>
        <HM h={uberH} m={uberM} setH={setUberH} setM={setUberM} label={uberName} />
      </div>
      <p className="mt-1.5 text-sm font-bold text-ink/60">
        {!punch ? "打開 Uber App → 收入 → 上線時間，照抄就好" : running ? "收工後這段會自動加進來" : "按上面「🛵 開始外送」自動計時（含等單時間）；沒打卡也可以直接填"}
      </p>

      <div className="mt-4 mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2">
        <label htmlFor={`income-${date}`} className="font-extrabold">
          💰 {day}外送收入 <span className="text-sm text-fire-dark">必填</span>
        </label>
        <span className="text-xs font-bold text-ink/55">🔒 只有你和關懷長、大隊長看得到</span>
      </div>
      <div className="flex items-center gap-1 rounded-2xl bg-bg px-4 ring-2 ring-transparent focus-within:bg-white focus-within:ring-fire/50">
        <span className="font-game text-2xl font-bold text-ink/50" aria-hidden>
          $
        </span>
        <input
          id={`income-${date}`}
          value={incomeStr}
          onChange={(e) => setIncomeStr(cleanDigits(e.target.value, 7))}
          onFocus={selectAllOnFocus}
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="照抄 Uber App 的金額"
          className="min-h-14 w-full min-w-0 bg-transparent font-game text-2xl font-bold outline-none placeholder:font-sans placeholder:text-base placeholder:text-ink/35"
        />
        <span className="shrink-0 text-sm font-bold text-ink/60">元</span>
      </div>
      <p className="mt-1.5 text-sm font-bold text-ink/60">照抄 Uber App 當天收入（含小費、加成），不含新手 80 趟獎勵和推薦獎金；沒收入填 0</p>

      {/* 💵 補貼（2026/11/28）：平常收成一行小連結 */}
      {extras != null &&
        (extraOpen ? (
          <div className="mt-3 rounded-2xl bg-mint px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`extra-${date}`} className="font-extrabold">
                💵 補貼入帳 <span className="text-xs font-bold text-ink/60">不必填</span>
              </label>
              {!firstExtra && (
                <button type="button" onClick={() => (setExtraOpen(false), setExtraStr(""), setExtraNote(DEFAULT_EXTRA_NOTE))} className="min-h-11 px-2 text-sm font-bold text-ink/60">
                  收起
                </button>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1 rounded-2xl bg-white px-3 ring-2 ring-transparent focus-within:ring-fire/50">
              <span className="font-game text-xl font-bold text-ink/50" aria-hidden>
                $
              </span>
              <input
                id={`extra-${date}`}
                value={extraStr}
                onChange={(e) => setExtraStr(cleanDigits(e.target.value, 7))}
                onFocus={selectAllOnFocus}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="金額"
                className="min-h-12 w-full min-w-0 bg-transparent font-game text-xl font-bold outline-none placeholder:font-sans placeholder:text-base placeholder:text-ink/35"
              />
              <span className="shrink-0 text-sm font-bold text-ink/60">元</span>
            </div>
            <label htmlFor={`extra-cover-${date}`} className="mt-2 block text-sm font-extrabold">
              補哪兩週？
            </label>
            <select
              id={`extra-cover-${date}`}
              value={extraCover}
              onChange={(e) => setExtraCover(e.target.value)}
              className="min-h-12 w-full rounded-2xl bg-white px-3 font-bold outline-none focus:ring-2 focus:ring-fire/50"
            >
              {covers.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs font-bold text-ink/60">Uber 保障補貼補的是前兩週，照 Uber App 上寫的期間選</p>
            <label htmlFor={`extra-note-${date}`} className="mt-2 block text-sm font-extrabold">
              備註
            </label>
            <input
              id={`extra-note-${date}`}
              value={extraNote}
              maxLength={40}
              onChange={(e) => setExtraNote(e.target.value)}
              className="min-h-12 w-full rounded-2xl bg-white px-3 font-bold outline-none focus:ring-2 focus:ring-fire/50"
            />
            <p className="mt-1.5 text-xs font-bold text-ink/60">
              {day}是入帳日；照補的那兩週各自的外送時間比例，算進那兩週的收入和時薪（{day}時薪不含）。開跑前、或那週沒有外送時間的部分只記金額。不算趟數、不影響排行
              {firstExtra ? "。要刪掉就把金額清空再儲存" : ""}
              {extras.length > 1 && `（這天還有另外 ${extras.length - 1} 筆，到「我的紀錄」看）`}
            </p>
            {extraBad && <p className="mt-1 text-sm font-bold text-[#B23A2E]">補貼金額至少 1 元；沒有補貼就清空</p>}
          </div>
        ) : (
          <button type="button" onClick={() => setExtraOpen(true)} className="mt-2 min-h-11 text-sm font-extrabold text-ink/70 underline decoration-[#23743F] decoration-2 underline-offset-4">
            ＋ 有補貼入帳？（Uber 保障補貼，兩週一次）
          </button>
        ))}

      <div className="mt-4 mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="shrink-0 font-extrabold">💼 本業時間</p>
        <button
          type="button"
          onClick={sameAsYesterday}
          disabled={!yesterdayJob}
          className="min-h-11 rounded-full bg-peach px-4 text-sm font-extrabold text-ink transition active:scale-[0.97] disabled:opacity-45"
        >
          {yesterdayJob ? `同昨天（${formatMinutes(yesterdayJob)}）` : "同昨天（昨天沒填）"}
        </button>
      </div>
      <HM h={jobH} m={jobM} setH={setJobH} setM={setJobM} label="本業時間" />

      <div className="mt-4 space-y-2">
        <ErrorText>{uber == null || job == null ? "「時」0 到 24、「分」0 到 59" : state.error}</ErrorText>
        {!dirty && state.ok && <OkText>{state.ok}</OkText>}
        {!incomeOk && <p className="text-center text-sm font-bold text-ink/60">💰 外送收入填了才能儲存（沒收入請填 0）</p>}
        <Button type="button" onClick={() => trySave()} disabled={pending || !dirty || uber == null || job == null || !incomeOk || extraBad}>
          {pending ? "儲存中…" : saved ? (dirty ? "儲存修改" : queued ? "⏳ 已暫存，等網路恢復" : "✓ 已儲存") : "儲存工時"}
        </Button>
      </div>

      <ConfirmDialog
        open={askZeroUber}
        icon="🛵"
        title={`有收入但${uberName}是 0，要不要補填？`}
        confirmText="確定儲存"
        cancelText="去補填"
        onCancel={() => {
          after.current = null;
          setAskZeroUber(false);
          uberRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          uberRef.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
        }}
        onConfirm={() => {
          setAskZeroUber(false);
          trySave(true);
        }}
      >
        {punch ? "外送時間＝從開始外送到收工（含等單時間）。" : "上線時間在 Uber App → 收入 → 上線時間，照抄就好。"}
      </ConfirmDialog>

      <ConfirmDialog
        open={!!askFlags}
        icon="🤔"
        title={askFlags?.[0]?.question ?? ""}
        confirmText="我確定"
        cancelText="回去改"
        onCancel={() => {
          after.current = null;
          setAskFlags(null);
        }}
        onConfirm={() => {
          setAskFlags(null);
          void submit();
        }}
      >
        {askFlags?.map((f) => f.reason).join("、")}，確定沒填錯嗎？
      </ConfirmDialog>

      {party != null && (
        <HoursParty
          party={party}
          onClose={() => {
            setParty(null);
            runAfter();
          }}
        />
      )}
    </Card>
  );
}

// 工時達標、拿到新徽章的慶祝卡（工作卡存檔、打卡收工共用）
export function HoursParty({ party, onClose }: { party: { reached: number | null; badges: NewBadge[] }; onClose: () => void }) {
  return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-6">
          <Confetti count={party.badges.length ? 80 : 45} />
          <div role="alertdialog" aria-modal="true" aria-labelledby="hours-party" className="animate-pop w-full max-w-xs rounded-[32px] bg-white px-6 pb-6 pt-7 text-center shadow-[var(--shadow-pop)]">
            {party.reached != null ? (
              <>
                <p className="text-5xl" aria-hidden>
                  ⏱️🎉
                </p>
                <p id="hours-party" className="mt-2 font-game text-4xl font-bold text-fire">
                  {formatMinutes(party.reached)}！
                </p>
                <p className="mt-2 text-lg font-extrabold">今天工時達標，每天一趟，越跑越近！</p>
              </>
            ) : (
              <p id="hours-party" className="sr-only">
                拿到新徽章
              </p>
            )}
            {party.badges.length > 0 && (
              <div className={party.reached != null ? "mt-3" : ""}>
                <NewBadges badges={party.badges} />
              </div>
            )}
            <button
              type="button"
              autoFocus
              data-fab-avoid
              onClick={onClose}
              className="mt-5 min-h-14 w-full rounded-full bg-fire px-5 text-xl font-black text-white shadow-[var(--shadow-pop)] transition active:scale-[0.97]"
            >
              好耶！
            </button>
          </div>
        </div>
  );
}

// 「時」「分」兩格，各有 −／＋（分一次 5 分鐘；也可以直接打字）
// 2026/11/29：iPhone 放大字體時曾被擠成一條線 → 兩格放不下就自動上下兩排（flex-wrap＋每格最少要放得下按鈕和 3 位數），
// 輸入框最少 3 位數寬、不會被按鈕擠掉；沒填顯示淡灰「0」。按鈕 36px、間距縮小，375px 以上的手機一般字體維持同一排
function HM({ h, m, setH, setM, label }: { h: string; m: string; setH: (v: string) => void; setM: (v: string) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Stepper value={h} set={setH} step={1} max={24} unit="時" label={`${label}（時）`} />
      <Stepper value={m} set={setM} step={5} max={59} unit="分" label={`${label}（分）`} />
    </div>
  );
}

function Stepper({ value, set, step, max, unit, label }: { value: string; set: (v: string) => void; step: number; max: number; unit: string; label: string }) {
  const n = /^\d+$/.test(value) ? Number(value) : 0;
  const bump = (by: number) => {
    const next = Math.max(0, Math.min(max, n + by));
    set(next ? String(next) : "");
  };
  const btn = "flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-xl font-black text-ink shadow-sm transition active:scale-90 disabled:opacity-35";
  return (
    <div className="flex min-w-fit flex-[1_1_0] items-center gap-0.5 rounded-2xl bg-bg p-1">
      <button type="button" className={btn} onClick={() => bump(-step)} disabled={n <= 0} aria-label={`${label}減少`}>
        −
      </button>
      <input
        value={value}
        onChange={(e) => set(cleanDigits(e.target.value, 2))}
        onFocus={selectAllOnFocus}
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder="0"
        size={3}
        aria-label={label}
        className="w-[3ch] min-w-[3ch] flex-1 bg-transparent text-center font-game text-2xl font-bold outline-none placeholder:text-ink/30"
      />
      <span className="shrink-0 text-sm font-bold text-ink/60">{unit}</span>
      <button type="button" className={btn} onClick={() => bump(step)} disabled={n >= max} aria-label={`${label}增加`}>
        ＋
      </button>
    </div>
  );
}

// 進度圈：到目標就整圈、變金色；中間寫百分比
export function Ring({ value, target, size = 76 }: { value: number; target: number; size?: number }) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, target ? value / target : 0);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(38 55 70 / 0.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={p >= 1 ? "var(--gold)" : "var(--fire)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-game text-base font-bold">{p >= 1 ? "🎉" : `${Math.round(p * 100)}%`}</span>
    </div>
  );
}
