"use client";

import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { NewBadge } from "@/lib/badges";
import { dateParts } from "@/lib/uber-time";
import { formatMinutes } from "@/lib/hours";
import { closedMinutes, elapsedClock, REMIND_AFTER_MS, sessionCap, sessionMinutes, taipeiDate, taipeiHM, type PunchSession } from "@/lib/punch";
import type { PunchPayload } from "@/lib/submit-types";
import type { QueueItem } from "@/lib/offline-queue";
import { HoursParty } from "./work-hours-card";
import type { SendResult } from "./use-submit";

type Props = {
  sessions: PunchSession[]; // 伺服器上的打卡紀錄（上一週＋這一週）
  queued: QueueItem[]; // 暫存在手機、還沒送到的開始／收工
  now: number;
  today: string;
  editable: string[]; // 還能改的日期
  canStart: boolean; // 今天可以回報（比賽期間、沒鎖）
  uberOf: (date: string) => number; // 那天工作卡上的外送時間（分鐘）
  send: (kind: "punch", key: string, label: string, payload: PunchPayload, known: string[]) => Promise<SendResult>;
};

const remindKey = (id: number | string) => `dk-punch-remind:${id}`;

// 🛵 打卡計工時（2026/11/27 使用者要求）
// - 「🛵 開始外送」大按鈕 → 計時中「已外送 1:23　🏁 收工」；一天可以打很多段，收工後加進今天工作卡的「外送時間」
// - 計時在手機上跑，不發請求；只有按開始、收工、改紀錄時才送一次
// - 超過 12 小時跳提醒；過了隔天 04:00 自動停在 04:00，標「⚠️ 忘了收工？請確認」
export function PunchCard({ sessions, queued, now, today, editable, canStart, uberOf, send }: Props) {
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [party, setParty] = useState<{ reached: number | null; badges: NewBadge[] } | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [askDelete, setAskDelete] = useState<PunchSession | null>(null);
  const [remindOff, setRemindOff] = useState<string | null>(null);
  const [tick, setTick] = useState(now);
  const [askMode, setAskMode] = useState<{ date: string; manual: number; seg: number; closed: number } | null>(null);

  // 計時中時每 15 秒更新一次畫面上的時間（只在手機上算）
  useEffect(() => setTick(now), [now]);

  // 正在計時的那段：伺服器的，再套上手機暫存的開始／收工
  const running = useMemo(() => {
    let open: { id: number | string; started: number; queued: boolean } | null = null;
    const s = sessions.find((x) => !x.ended_at);
    if (s) open = { id: s.id, started: Date.parse(s.started_at), queued: false };
    for (const it of queued) {
      if (it.kind !== "punch" || it.failed) continue;
      const p = it.payload as PunchPayload;
      if (p.action === "start" && p.at) open = { id: it.id, started: p.at, queued: true };
      if (p.action === "stop") open = null;
    }
    return open;
  }, [sessions, queued]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setTick(Date.now()), 15_000);
    const onVisible = () => document.visibilityState === "visible" && setTick(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [running]);

  const elapsed = running ? Math.max(0, tick - running.started) : 0;
  const overLong = !!running && elapsed >= REMIND_AFTER_MS && remindOff !== String(running.id) && !readRemindOff(running.id);
  const todayDone = closedMinutes(sessions, today);
  const todayCount = sessions.filter((s) => s.work_date === today && s.ended_at).length;
  const forgot = sessions.filter((s) => s.auto_closed && editable.includes(s.work_date));
  const logDates = [...new Set(sessions.filter((s) => s.ended_at && editable.includes(s.work_date)).map((s) => s.work_date))].sort().reverse();

  // 收工前：那天的外送時間是手動填的（跟打卡加總不一樣）就先問要取代還是加上去（2026/11/28）
  function tryStop() {
    if (!running) return;
    const date = taipeiDate(running.started);
    const manual = uberOf(date);
    const closed = closedMinutes(sessions, date);
    if (manual > 0 && manual !== closed) setAskMode({ date, manual, closed, seg: sessionMinutes(running.started, Date.now()) });
    else void punch("stop");
  }

  async function punch(action: "start" | "stop", mode?: "replace" | "add") {
    setPending(true);
    setMsg({});
    const at = Date.now();
    const r = await send("punch", `punch|${at}`, action === "start" ? "開始外送" : "收工", { action, at, mode }, []);
    setPending(false);
    if (r.type === "ok") {
      setMsg({ ok: r.state.ok });
      if (r.state.reached || r.state.badges?.length) setParty({ reached: r.state.reached ?? null, badges: r.state.badges ?? [] });
    } else if (r.type === "queued") setMsg({ ok: action === "start" ? "⏳ 網路不穩，已記下開始時間，恢復後自動送出" : "⏳ 網路不穩，已記下收工時間，恢復後自動送出" });
    else if (r.type === "rejected") setMsg({ error: r.error });
    else if (r.type === "auth") setMsg({ error: "登入過期了，請重新登入。" });
  }

  function dismissRemind() {
    if (!running) return;
    setRemindOff(String(running.id));
    try {
      sessionStorage.setItem(remindKey(running.id), "1");
    } catch {}
  }

  return (
    <div data-help-video="punch" className="space-y-2">
      {running ? (
        <section aria-live="polite" className="rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)] ring-3 ring-fire md:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink/70">
                <span className="inline-block size-2.5 animate-pulse rounded-full bg-fire motion-reduce:animate-none" aria-hidden />
                計時中・{taipeiHM(running.started)} 開始{running.queued && "（⏳ 等網路）"}
              </p>
              <p className="mt-0.5 text-xl font-black">
                已外送 <b className="font-game text-4xl md:text-5xl">{elapsedClock(elapsed)}</b>
              </p>
            </div>
            <button type="button" data-fab-avoid disabled={pending} onClick={tryStop} className="btn-3d min-h-16 shrink-0 rounded-full bg-fire px-5 text-xl font-black text-white disabled:opacity-60 md:px-7 md:text-2xl">
              🏁 收工
            </button>
          </div>
          <p className="mt-2 text-xs font-bold text-ink/55">回報趟數、儲存工作卡都不會停止計時；收工後自動加進{running.started && taipeiDate(running.started) !== today ? ` ${dateParts(taipeiDate(running.started)).md} ` : "今天"}的外送時間</p>
          {!running.queued && (
            <button type="button" onClick={() => setAskDelete(sessions.find((x) => x.id === running.id) ?? null)} className="mt-1 min-h-11 text-sm font-bold text-ink/60 underline underline-offset-4">
              按錯了，取消這次計時
            </button>
          )}
        </section>
      ) : (
        <button
          type="button"
          data-fab-avoid
          disabled={pending || !canStart}
          onClick={() => punch("start")}
          className="flex min-h-16 w-full items-center justify-center gap-2 rounded-full bg-gold text-2xl font-black text-ink shadow-[0_4px_0_var(--gold-dark)] transition active:translate-y-1 active:shadow-none disabled:opacity-50 md:min-h-[68px] md:text-[26px]"
        >
          🛵 開始外送
        </button>
      )}

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-bold text-ink/70 md:text-base">
        {todayCount > 0 && (
          <span>
            今天打卡 {formatMinutes(todayDone)}（{todayCount} 段）
          </span>
        )}
        {logDates.length > 0 && (
          <button type="button" aria-expanded={showLog} onClick={() => setShowLog((v) => !v)} className="min-h-11 font-extrabold text-ink underline decoration-fire decoration-2 underline-offset-4">
            {showLog ? "收起打卡紀錄" : "打卡紀錄 ›"}
          </button>
        )}
        {!running && todayCount === 0 && !logDates.length && <span>出門跑單按一下，收工再按一下，工時自動算</span>}
      </div>
      {msg.ok && <p className="text-center text-sm font-extrabold text-[#23743F]">{msg.ok}</p>}
      {msg.error && (
        <p role="alert" className="rounded-2xl bg-[#FFE4E0] px-4 py-2 text-center text-sm font-bold text-[#8F2C20]">
          {msg.error}
        </p>
      )}

      {/* 忘了收工：自動停在隔天 04:00 的，請學員確認 */}
      {forgot.map((s) => (
        <div key={s.id} role="alert" className="rounded-[18px] bg-gold px-4 py-3 font-extrabold text-ink">
          <p>⚠️ 忘了收工？請確認</p>
          <p className="mt-0.5 text-sm font-bold">
            {dateParts(s.work_date).md}
            {dateParts(s.work_date).wd} {taipeiHM(Date.parse(s.started_at))} 開始，系統停在隔天 04:00（{formatMinutes(sessionMinutes(Date.parse(s.started_at), Date.parse(s.ended_at!)))}）
          </p>
          <button
            type="button"
            onClick={() => {
              setShowLog(true);
              setEditId(s.id);
            }}
            className="mt-2 min-h-11 rounded-full bg-white px-4 text-sm font-extrabold"
          >
            確認時間 ›
          </button>
        </div>
      ))}

      {showLog && (
        <section className="rounded-[22px] bg-white p-4 shadow-[var(--shadow-soft)]">
          <h3 className="font-black">🕒 打卡紀錄</h3>
          <p className="text-xs font-bold text-ink/55">只有你和關懷長、大隊長、管理員看得到・改了會自動調整那天的外送時間</p>
          {logDates.map((d) => (
            <div key={d} className="mt-3">
              <p className="text-sm font-extrabold text-ink/70">
                {d === today ? "今天" : `${dateParts(d).md}${dateParts(d).wd}`}・共 {formatMinutes(closedMinutes(sessions, d))}
              </p>
              <ul className="mt-1 divide-y divide-ink/8">
                {sessions
                  .filter((s) => s.work_date === d && s.ended_at)
                  .map((s) =>
                    editId === s.id ? (
                      <SessionEditor key={s.id} s={s} send={send} onDone={(ok) => (setEditId(null), ok && setMsg({ ok }))} />
                    ) : (
                      <li key={s.id} className="flex min-h-12 items-center justify-between gap-2">
                        <span className="font-bold">
                          {taipeiHM(Date.parse(s.started_at))}–{taipeiHM(Date.parse(s.ended_at!))}
                          {taipeiDate(Date.parse(s.ended_at!)) !== s.work_date && <span className="text-xs text-ink/55">（隔天）</span>}
                          <span className="ml-2 text-ink/65">{formatMinutes(sessionMinutes(Date.parse(s.started_at), Date.parse(s.ended_at!)))}</span>
                          {s.auto_closed && <span className="ml-1.5 rounded-full bg-gold px-2 py-0.5 text-xs font-black">⚠️ 請確認</span>}
                        </span>
                        <span className="flex shrink-0 gap-1.5">
                          <button type="button" onClick={() => setEditId(s.id)} className="min-h-11 rounded-full bg-bg px-3 text-sm font-extrabold">
                            改
                          </button>
                          <button type="button" onClick={() => setAskDelete(s)} className="min-h-11 rounded-full bg-bg px-3 text-sm font-extrabold text-[#B23A2E]">
                            刪
                          </button>
                        </span>
                      </li>
                    ),
                  )}
              </ul>
            </div>
          ))}
        </section>
      )}

      <ConfirmDialog
        open={overLong}
        icon="⏰"
        title="已經外送超過 12 小時，是不是忘了收工？"
        confirmText="🏁 現在收工"
        cancelText="還在跑"
        onCancel={dismissRemind}
        onConfirm={() => {
          dismissRemind();
          tryStop();
        }}
      >
        收工後可以在「打卡紀錄」改成實際收工的時間。
      </ConfirmDialog>

      <ConfirmDialog
        open={!!askDelete}
        icon="🗑️"
        title="刪掉這段打卡？"
        confirmText="刪掉"
        danger
        onCancel={() => setAskDelete(null)}
        onConfirm={async () => {
          const s = askDelete!;
          setAskDelete(null);
          const r = await send("punch", `punch-del|${s.id}`, "刪打卡", { action: "delete", id: s.id }, []);
          setMsg(r.type === "ok" ? { ok: r.state.ok } : r.type === "rejected" ? { error: r.error } : { error: "網路不穩，沒有刪成功，請等一下再試。" });
        }}
      >
        {askDelete && `${taipeiHM(Date.parse(askDelete.started_at))}–${askDelete.ended_at ? taipeiHM(Date.parse(askDelete.ended_at)) : "計時中"}，外送時間會扣回來。`}
      </ConfirmDialog>

      {askMode && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 text-ink backdrop-blur-[2px] sm:items-center" onClick={() => setAskMode(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="punch-mode" className="animate-pop w-full max-w-sm rounded-[28px] bg-white p-6 text-center shadow-[var(--shadow-soft)]" onClick={(e) => e.stopPropagation()}>
            <p className="text-5xl" aria-hidden>
              🛵
            </p>
            <h2 id="punch-mode" className="mt-3 text-xl font-extrabold">
              {askMode.date === today ? "今天" : `${dateParts(askMode.date).md} 那天`}已經手動填了 {hoursText(askMode.manual)}，要怎麼算？
            </h2>
            <p className="mt-2 text-ink/70">這段打卡 {formatMinutes(askMode.seg)}</p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setAskMode(null);
                  void punch("stop", "replace");
                }}
                className="min-h-12 rounded-full bg-fire px-5 py-3 text-lg font-extrabold text-white transition active:scale-[0.97]"
              >
                用打卡時間取代
                <span className="block text-sm font-bold opacity-90">外送時間變成 {formatMinutes(askMode.closed + askMode.seg)}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskMode(null);
                  void punch("stop", "add");
                }}
                className="min-h-12 rounded-full bg-peach px-5 py-3 text-lg font-extrabold text-ink transition active:scale-[0.97]"
              >
                加上去
                <span className="block text-sm font-bold text-ink/70">外送時間變成 {formatMinutes(askMode.manual + askMode.seg)}</span>
              </button>
              <button type="button" onClick={() => setAskMode(null)} className="min-h-11 rounded-full px-5 font-bold text-ink/60">
                先不收工
              </button>
            </div>
          </div>
        </div>
      )}

      {party && <HoursParty party={party} onClose={() => setParty(null)} />}
    </div>
  );
}

// 「3 小時」「2.5 小時」「45 分」
function hoursText(min: number): string {
  if (min < 60) return `${min} 分`;
  const h = Math.round((min / 60) * 10) / 10;
  return `${h} 小時`;
}

function readRemindOff(id: number | string): boolean {
  try {
    return sessionStorage.getItem(remindKey(id)) === "1";
  } catch {
    return false;
  }
}

// 改一段的開始、收工時間（收工比開始早＝隔天）；「⚠️ 請確認」的那段按「時間沒錯」也會拿掉提醒
function SessionEditor({ s, send, onDone }: { s: PunchSession; send: Props["send"]; onDone: (ok?: string) => void }) {
  const [start, setStart] = useState(taipeiHM(Date.parse(s.started_at)));
  const [end, setEnd] = useState(taipeiHM(Date.parse(s.ended_at!)));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const cap = sessionCap(s.work_date);
  const unchanged = start === taipeiHM(Date.parse(s.started_at)) && end === taipeiHM(Date.parse(s.ended_at!));

  async function save() {
    setPending(true);
    setError("");
    const r = await send("punch", `punch-edit|${s.id}`, "改打卡", { action: "edit", id: s.id, start, end }, []);
    setPending(false);
    if (r.type === "ok") onDone(r.state.ok);
    else if (r.type === "rejected") setError(r.error);
    else setError("網路不穩，沒有存成功，請等一下再試。");
  }

  const field = "min-h-12 w-full rounded-2xl bg-bg px-3 font-game text-xl font-bold outline-none focus:bg-white focus:ring-2 focus:ring-fire/50";
  return (
    <li className="py-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm font-extrabold">
          開始
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
        </label>
        <label className="text-sm font-extrabold">
          收工
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={field} />
        </label>
      </div>
      <p className="mt-1 text-xs font-bold text-ink/55">收工比開始早＝隔天；最晚到隔天 {taipeiHM(cap)}</p>
      {error && (
        <p role="alert" className="mt-1 text-sm font-bold text-[#B23A2E]">
          {error}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={pending} onClick={save} className="min-h-11 flex-1 rounded-full bg-fire px-4 font-extrabold text-white disabled:opacity-60">
          {pending ? "儲存中…" : s.auto_closed && unchanged ? "時間沒錯" : "儲存"}
        </button>
        <button type="button" onClick={() => onDone()} className="min-h-11 rounded-full bg-bg px-4 font-extrabold">
          取消
        </button>
      </div>
    </li>
  );
}
