"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ErrorText, OkText } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Confetti } from "@/components/confetti";
import { RiderIcon } from "@/components/rider-icon";
import { NewBadges } from "@/components/new-badges";
import { SLOT_QICONS } from "@/components/q-icons";
import { SLOT_TIMES, SLOTS, type Slot } from "@/lib/slots";
import { money } from "@/lib/earnings";
import type { DayHours } from "@/lib/hours";
import { checkTrips, type AlertLimits, type Flag } from "@/lib/anomaly";
import { queueKey } from "@/lib/offline-queue";
import { NO_ROW, type Celebrate } from "@/lib/submit-types";
import { deadlineParts, remainText } from "@/lib/uber-time";
import { cleanDigits, selectAllOnFocus } from "@/lib/digits";
import type { SendResult } from "./use-submit";

type Row = { report_date: string; slot: string; trips: number; queued?: boolean };
export type Day = { value: string; md: string; wd: string; isToday: boolean; enabled: boolean; late: boolean; future: boolean };

const key = (date: string, slot: string) => `${date}|${slot}`;

// 其他地方要跳到某一天的工時卡（首頁「昨天的收入還沒填」提醒）：gotoHours("2026-11-23")
export const GOTO_HOURS_EVENT = "goto-hours";
export function gotoHours(date: string) {
  window.dispatchEvent(new CustomEvent(GOTO_HOURS_EVENT, { detail: { date } }));
}

// 回報面板（2026/11/23 改版）：按「＋ 回報一筆」從下方滑出 ① 哪一天 ② 哪個時段 ③ 跑了幾趟 → 送出
// 同一天同一時段只有一筆：點已回報的時段就是修改，也可以在這裡刪除
// 訊號不好時內容暫存在手機（use-submit.ts）；數字太誇張先跳確認卡（anomaly.ts）
export default function ReportSheet({
  open,
  onClose,
  week,
  now,
  lateLockAt,
  reports,
  hours,
  noviceTip,
  onFillHours,
  send,
  limits,
  party,
  setParty,
}: {
  open: boolean;
  onClose: () => void;
  week: Day[]; // 上一週七天＋這一週七天；enabled 已照現在時間算好（過了補填時間會變 false）
  now: number; // 每分鐘更新
  lateLockAt: string | null; // 上一週補填截止時間（只有還能補時才有）
  reports: Row[];
  hours: Record<string, DayHours>;
  noviceTip: string | null;
  onFillHours: (date: string) => void;
  send: (kind: "report", key: string, label: string, payload: { date: string; slot: string; trips: number | null; intent: "save" | "delete" }, known: string[]) => Promise<SendResult>;
  limits: AlertLimits;
  party: Celebrate | null;
  setParty: (c: Celebrate | null) => void;
}) {
  const dates = week.filter((d) => d.enabled);
  const defaultDate = (week.find((d) => d.isToday && d.enabled) ?? dates.at(-1))?.value ?? "";
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [date, setDate] = useState(defaultDate);
  const [slot, setSlot] = useState<Slot | "">("");
  const [trips, setTrips] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [askFlags, setAskFlags] = useState<Flag[] | null>(null);

  const existing = new Map(reports.map((r) => [key(r.report_date, r.slot), r]));
  const current = slot ? existing.get(key(date, slot)) : undefined;

  function pick(nextDate: string, nextSlot: Slot | "") {
    setDate(nextDate);
    setSlot(nextSlot);
    setMsg({});
    const r = nextSlot ? existing.get(key(nextDate, nextSlot)) : undefined;
    setTrips(r ? String(r.trips) : "");
  }

  // 面板開著時背景不要跟著捲；Esc 關閉
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  async function submit(intent: "save" | "delete") {
    if (!slot) return;
    setPending(true);
    setMsg({});
    const label = `${dayName?.md ?? date} ${slot}`;
    const known = [current && !current.queued ? String(current.trips) : NO_ROW];
    const r = await send("report", queueKey("report", date, slot), label, { date, slot, trips: intent === "delete" ? null : Number(trips), intent }, known);
    setPending(false);
    if (r.type === "ok") {
      setSlot("");
      setTrips("");
      if (r.state.celebrate) {
        setParty(r.state.celebrate);
        onClose();
      } else setMsg({ ok: r.state.ok });
    } else if (r.type === "queued") {
      setSlot("");
      setTrips("");
      onClose(); // 首頁會顯示「網路不穩，已幫你暫存」
    } else if (r.type === "rejected") setMsg({ error: r.error });
    else if (r.type === "auth") setMsg({ error: "登入過期了，請重新登入後再送一次（剛填的數字還在這裡）。" });
    else setMsg({ error: "現在沒有網路，刪除要等網路恢復再按一次。" });
  }

  // 送出前檢查：超過門檻先跳確認卡
  function trySave() {
    const n = Number(trips);
    const others = reports.filter((r) => r.report_date === date && r.slot !== slot).map((r) => ({ slot: r.slot, trips: r.trips }));
    const flags = checkTrips([...others, { slot, trips: n }], limits).filter((f) => f.code === "day_trips" || f.slot === slot);
    if (flags.length) setAskFlags(flags);
    else void submit("save");
  }

  const n = Number(trips) || 0;
  const bump = (by: number) => setTrips(String(Math.max(1, Math.min(200, n + by))));
  const lateOpen = !!lateLockAt && week.some((d) => d.late && d.enabled);
  const rows = [
    { title: lateOpen ? "上一週・可補" : "上一週・🔒 已鎖住，只能看", days: week.filter((d) => d.late) },
    { title: "這一週", days: week.filter((d) => !d.late) },
  ];
  const dayName = week.find((d) => d.value === date);
  const locked = !!dayName && !dayName.enabled; // 鎖住的日子：可以點進去看填過的數字，不能改
  const todayDay = week.find((d) => d.isToday && d.enabled) ?? dates.at(-1);
  const lock = lateLockAt ? deadlineParts(new Date(lateLockAt)) : null;
  const left = lateLockAt ? remainText(Date.parse(lateLockAt) - now) : "";

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/45" onClick={onClose}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="回報一筆"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-3 lg:pb-6 lg:max-w-[720px] lg:px-8 lg:pt-5"
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xl font-black">回報一筆</h2>
              <button type="button" onClick={onClose} className="min-h-11 rounded-full bg-bg px-4 text-sm font-bold">
                關閉
              </button>
            </div>

            {noviceTip && <p className="mb-3 rounded-2xl bg-cream px-3 py-2 text-sm font-extrabold">{noviceTip}</p>}

            {/* 補填倒數（週一 04:00～12:00；每分鐘更新） */}
            {lateOpen && lock && (
              <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-gold px-3 py-2.5 font-extrabold text-ink">
                <p>
                  {dayName?.late ? `補填 ${dayName.md}${dayName.wd}` : "⏰ 上一週還能補"}
                  <span className="whitespace-nowrap">　還剩 {left}</span>
                  <span className="whitespace-nowrap text-sm font-bold">（{lock.time} 截止）</span>
                </p>
                {dayName?.late && todayDay && (
                  <button type="button" onClick={() => pick(todayDay.value, "")} className="min-h-11 shrink-0 rounded-full bg-white px-3 text-sm font-black text-ink">
                    回到今天 ›
                  </button>
                )}
              </div>
            )}

            <p className="mb-1.5 font-extrabold">① 哪一天</p>
            {rows.map((g) => (
              <div key={g.title || "week"} className="mb-2">
                <p className={`mb-1 text-xs font-extrabold ${g.days[0]?.late && !lateOpen ? "text-ink/60" : "text-fire-dark"}`}>{g.title}</p>
                <div className="grid grid-cols-7 gap-1">
                  {g.days.map((d) => {
                    const on = date === d.value;
                    const has = reports.some((r) => r.report_date === d.value);
                    const canFix = d.late && d.enabled; // 可補
                    const shut = !d.enabled; // 🔒：鎖住或還沒到
                    return (
                      <button
                        key={d.value}
                        type="button"
                        disabled={d.future}
                        aria-pressed={on}
                        aria-label={`${d.md}${d.wd}${d.isToday ? " 今天" : ""}${canFix ? " 可補" : shut ? (d.future ? " 還沒到" : " 已鎖住，只能看") : ""}`}
                        onClick={() => pick(d.value, "")}
                        className={`relative flex min-h-14 flex-col items-center justify-center rounded-xl leading-tight transition active:scale-95 disabled:cursor-not-allowed ${
                          on ? "bg-fire text-white" : d.isToday ? "bg-cream" : canFix ? "bg-cream ring-2 ring-gold" : "bg-bg"
                        } ${d.future ? "opacity-40" : shut && !on ? "text-ink/55" : ""}`}
                      >
                        {canFix && <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-1.5 text-[11px] font-black leading-4 text-ink">可補</span>}
                        <span className="text-xs font-bold">{d.isToday ? "今天" : d.wd.replace(/[（）]/g, "")}</span>
                        <span className="font-game text-[15px] font-bold">{d.md}</span>
                        {shut && <span className="absolute left-0.5 top-0.5 text-[10px] leading-none" aria-hidden>🔒</span>}
                        {has && !on && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-[#2E9E5B]" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <p className="mb-1.5 mt-3 font-extrabold">② 哪個時段</p>
            <div className="grid grid-cols-3 gap-2">
              {SLOTS.map((s) => {
                const done = existing.get(key(date, s));
                const on = slot === s;
                const Icon = SLOT_QICONS[s];
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(date, s)}
                    className={`relative flex min-h-[84px] flex-col items-center justify-center rounded-2xl px-1 py-1.5 font-extrabold transition active:scale-95 ${
                      on ? "bg-peach ring-3 ring-fire" : "bg-bg"
                    }`}
                  >
                    <Icon className="size-8" />
                    <span className="text-[15px] leading-tight">{s}</span>
                    {SLOT_TIMES[s] && <span className="text-xs font-bold text-ink/65">{SLOT_TIMES[s]}</span>}
                    {done && (
                      <span className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.5 font-game text-xs font-bold ${done.queued ? "bg-gold text-ink" : "bg-[#2E9E5B] text-white"}`}>
                        {done.queued ? "⏳" : "✓"}
                        {done.trips}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {locked ? (
              <p className="mt-4 rounded-2xl bg-bg px-3 py-3 text-center font-extrabold text-ink/75">
                🔒 {dayName?.md}
                {dayName?.wd} 已經鎖住，只能看、不能改
                {dayName?.late ? `（上一週只能補到週一${lock?.time ?? "中午 12:00"}）` : ""}
              </p>
            ) : (
            <>
            <p className="mb-1.5 mt-4 font-extrabold">③ 跑了幾趟</p>
            <div className={`flex items-center gap-2 transition ${slot ? "" : "opacity-40"}`}>
              <button type="button" disabled={!slot} onClick={() => bump(-1)} className="size-14 shrink-0 rounded-2xl bg-peach text-3xl font-black text-fire-dark active:scale-95" aria-label="少一趟">
                −
              </button>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                disabled={!slot}
                value={trips}
                onChange={(e) => setTrips(cleanDigits(e.target.value, 3))}
                onFocus={selectAllOnFocus}
                placeholder={slot ? "0" : "先選時段"}
                aria-label="趟數"
                size={3}
                className="min-h-14 w-full min-w-[3.3ch] rounded-2xl bg-bg text-center font-game text-4xl font-bold outline-none ring-2 ring-transparent placeholder:font-sans placeholder:text-base placeholder:text-ink/45 focus:bg-white focus:ring-fire/50"
              />
              <button type="button" disabled={!slot} onClick={() => bump(1)} className="size-14 shrink-0 rounded-2xl bg-peach text-3xl font-black text-fire-dark active:scale-95" aria-label="多一趟">
                ＋
              </button>
            </div>
            {current && <p className="mt-2 rounded-xl bg-cream px-3 py-2 text-sm font-bold">這個時段{current.queued ? "暫存了" : "填過"} {current.trips} 趟，送出會改成新的數字。</p>}

            <div className="mt-3 space-y-2">
              <ErrorText>{msg.error}</ErrorText>
              <OkText>{msg.ok}</OkText>
            </div>
            <button
              type="button"
              disabled={pending || !slot || !Number(trips)}
              onClick={trySave}
              className="btn-3d mb-1 mt-3 min-h-14 w-full rounded-full bg-fire text-xl font-black text-white disabled:opacity-50 disabled:shadow-none"
            >
              {pending ? "送出中…" : current ? "修改" : "送出"}
            </button>
            {current && !current.queued && (
              <button type="button" disabled={pending} onClick={() => setConfirmDelete(true)} className="mt-2 min-h-11 w-full rounded-full text-sm font-bold text-[#B23A2A]">
                刪除這筆回報
              </button>
            )}
            </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        icon="🗑️"
        title="刪掉這筆回報？"
        confirmText="確定刪除"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          void submit("delete");
          setConfirmDelete(false);
        }}
      >
        {current && dayName && `${dayName.md}${dayName.wd} ${slot} 的 ${current.trips} 趟`}
      </ConfirmDialog>

      <ConfirmDialog
        open={!!askFlags}
        icon="🤔"
        title={askFlags?.[0]?.question ?? ""}
        confirmText="我確定"
        cancelText="回去改"
        onCancel={() => setAskFlags(null)}
        onConfirm={() => {
          setAskFlags(null);
          void submit("save");
        }}
      >
        {askFlags?.map((f) => f.reason).join("、")}，確定沒填錯嗎？
      </ConfirmDialog>

      {/* 慶祝卡：不會自動消失、點空白處也不關，按【好耶！】才關；要蓋在自動打開的公告面板上面（暫存重送時可能同時出現） */}
      {party && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/45 p-5">
          <Confetti count={party.badges ? 80 : 45} />
          <div role="alertdialog" aria-modal="true" aria-labelledby="party-title" className="animate-pop max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-[28px] bg-white text-center shadow-2xl">
            <div className="dawn px-4 pb-5 pt-5 text-white">
              <RiderIcon still className="mx-auto size-20" />
              <p id="party-title" className="title-glow mt-1 whitespace-nowrap font-game text-[56px] font-bold leading-none">
                +{party.delta} 趟！
              </p>
              <p className="title-glow mt-2 text-lg font-black">{party.cheer}</p>
            </div>
            <div className="space-y-2 px-4 pb-5 pt-4">
              {party.badges && <NewBadges badges={party.badges} />}
              {party.line && <p className={`rounded-2xl px-3 py-2.5 font-extrabold ${party.rankUp ? "bg-cream" : "bg-bg"}`}>{party.line}</p>}
              {party.bonus && (
                <Link prefetch={false} href="/novice" className="flex min-h-11 items-center justify-center gap-1 rounded-2xl bg-peach px-3 py-2 font-extrabold">
                  🎁 再 {party.bonus.gap} 趟拿 {money(party.bonus.amount)}！<span className="text-fire-dark">看獎金 ›</span>
                </Link>
              )}
              <div className="flex gap-2 pt-2">
                {hours[party.date]?.income == null && (
                  <button
                    type="button"
                    onClick={() => {
                      const d = party.date;
                      setParty(null);
                      onFillHours(d);
                    }}
                    className="min-h-14 flex-1 rounded-full bg-cream px-2 text-[15px] font-black leading-tight text-ink"
                  >
                    💰 順便填收入
                  </button>
                )}
                <button type="button" autoFocus onClick={() => setParty(null)} className="btn-3d mb-1 min-h-14 flex-[1.3] rounded-full bg-fire px-4 text-xl font-black text-white">
                  好耶！
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
