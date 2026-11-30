"use client";

import { gotoHours } from "./report-panel";

// 首頁提醒條（只在需要時出現）：有回報趟數、但收入或上線時間沒填。填好才消失（伺服器每次重算，沒有關閉鈕）
// 點了換到那一天、捲到工作卡、收入欄拿到焦點；上一週可以補到週一中午 12:00（過了就不顯示）
function Bar({ date, text }: { date: string; text: string }) {
  return (
    <button
      type="button"
      onClick={() => gotoHours(date)}
      className="flex min-h-12 w-full items-center justify-between gap-2 rounded-[18px] bg-cream px-4 py-2 text-left font-extrabold ring-2 ring-gold transition active:scale-[0.99] md:min-h-14 md:px-5 md:text-lg"
    >
      <span>{text}</span>
      <span className="shrink-0 text-fire-dark">去填 ›</span>
    </button>
  );
}

export const IncomeReminder = ({ date }: { date: string }) => <Bar date={date} text="💰 昨天收入還沒填" />;
export const TodayCardReminder = ({ date }: { date: string }) => <Bar date={date} text="今天工作卡還沒填" />;
