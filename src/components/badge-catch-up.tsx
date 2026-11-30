"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { unseenBadges, type NewBadge } from "@/lib/badges";
import { markBadgesSeen, readSeen } from "./badge-seen";
import { NewBadges } from "./new-badges";
import { Confetti } from "./confetti";

// 🎉 補發慶祝（2026/11/25）：打開首頁時，已經拿到、但這支手機還沒看過的徽章依序跳出來
// （上線前就達標的人、管理員調低門檻後新拿到的人）。示範帳號照樣會跳。
export function BadgeCatchUp({ memberId, earned }: { memberId: string; earned: NewBadge[] }) {
  const [show, setShow] = useState<NewBadge[] | null>(null);
  // 一次只跳一個視窗（2026/11/25 使用者定順序）：自動打開的公告 → 補發徽章慶祝 → 「第一次來嗎？」
  // 等公告面板、慶祝卡都關掉才跳；跳之前在 <html> 標 data-badge-pending，讓「第一次來嗎？」等這裡結束
  useEffect(() => {
    const list = unseenBadges(earned, readSeen(memberId));
    if (!list.length) return;
    const root = document.documentElement;
    root.dataset.badgePending = "1";
    const start = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - start < 1200) return; // 讓首頁先出來、公告先打開
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
      clearInterval(timer);
      setShow(list);
    }, 400);
    return () => {
      clearInterval(timer);
      delete root.dataset.badgePending;
    };
  }, [memberId, earned]);
  if (!show) return null;
  const close = () => {
    markBadgesSeen(memberId, show.map((b) => b.id));
    delete document.documentElement.dataset.badgePending;
    setShow(null);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/45 p-5">
      <Confetti count={70} />
      <div role="alertdialog" aria-modal="true" aria-labelledby="catch-up-title" className="animate-pop max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-[28px] bg-white px-4 pb-5 pt-5 text-center shadow-2xl">
        <p id="catch-up-title" className="text-2xl font-black">
          🎉 你已經拿到 {show.length} 枚徽章！
        </p>
        <div className="mt-3">
          <NewBadges badges={show} heading={false} />
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={close} className="min-h-14 flex-1 rounded-full bg-bg px-3 font-black text-ink/75">
            好耶！
          </button>
          <Link prefetch={false} href="/records#badges" onClick={close} className="btn-3d mb-1 flex min-h-14 flex-[1.4] items-center justify-center rounded-full bg-fire px-3 text-lg font-black text-white">
            去看我的徽章
          </Link>
        </div>
      </div>
    </div>
  );
}
