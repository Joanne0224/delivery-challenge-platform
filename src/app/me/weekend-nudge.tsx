"use client";

import { useEffect, useState } from "react";
import { RiderIcon } from "@/components/rider-icon";
import { isWeekendNudgeTime } from "@/lib/weekend-nudge";

// 週末還沒回報的提醒卡（2026/11/25）：週六、週日晚上 20:00 以後打開首頁，這個 Uber 週還沒回報任何趟數就跳出來。
// 一天只跳一次（記在手機 localStorage，不寫資料庫）；按【去回報】打開回報面板。
export function WeekendNudge({ now, today, show, onReport }: { now: number; today: string; show: boolean; onReport: () => void }) {
  const [open, setOpen] = useState(false);
  const key = `dk-weekend-nudge:${today}`;
  useEffect(() => {
    if (!show || !isWeekendNudgeTime(now)) return;
    try {
      if (localStorage.getItem(key)) return;
    } catch {}
    // 一次只跳一個視窗：等公告、補發徽章慶祝等其他視窗關掉才出現（2026/11/25）
    const start = Date.now();
    const t = setInterval(() => {
      if (Date.now() - start < 1200) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"]') || document.documentElement.dataset.badgePending) return;
      clearInterval(t);
      setOpen(true);
    }, 400);
    return () => clearInterval(t);
  }, [show, now, key]);

  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {}
    setOpen(false);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-6" onClick={close}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="weekend-nudge" onClick={(e) => e.stopPropagation()} className="animate-pop w-full max-w-xs rounded-[32px] bg-white px-6 pb-6 pt-6 text-center shadow-[var(--shadow-pop)]">
        <RiderIcon className="mx-auto size-20" />
        <p id="weekend-nudge" className="mt-3 text-xl font-black">
          這週還沒回報喔，跑了幾趟？
        </p>
        <p className="mt-1.5 text-sm font-bold text-ink/65">週日晚上 Uber 就換週了，趁現在補上 🛵</p>
        <button
          type="button"
          autoFocus
          data-fab-avoid
          onClick={() => {
            close();
            onReport();
          }}
          className="mt-5 min-h-14 w-full rounded-full bg-fire px-5 text-xl font-black text-white shadow-[var(--shadow-pop)] transition active:scale-[0.97]"
        >
          去回報
        </button>
        <button type="button" onClick={close} className="mt-2 min-h-11 w-full rounded-full text-sm font-bold text-ink/65">
          等一下
        </button>
      </div>
    </div>
  );
}
