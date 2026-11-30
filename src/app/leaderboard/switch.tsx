"use client";

import { useState, type ReactNode } from "react";

// 個人／各組切換在手機上直接切，不回伺服器重算整頁（2026/11/21 省用量）；網址跟著改（replaceState 第一個參數一定要 null）。
// 電腦（lg）兩邊並排，不用切。
export function LeaderboardSwitch({ initial, individual, groups }: { initial: "me" | "groups"; individual: ReactNode; groups: ReactNode }) {
  const [tab, setTab] = useState(initial);
  function go(t: "me" | "groups") {
    setTab(t);
    window.history.replaceState(null, "", t === "groups" ? "/leaderboard?tab=groups" : "/leaderboard");
  }
  const btn = (t: "me" | "groups", icon: string, label: string) => (
    <button
      type="button"
      onClick={() => go(t)}
      aria-pressed={tab === t}
      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full font-extrabold transition ${tab === t ? "bg-fire text-white shadow-[var(--shadow-pop)]" : "text-ink/60"}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </button>
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white p-1.5 shadow-[var(--shadow-soft)] lg:hidden">
        {btn("me", "🙋", "個人")}
        {btn("groups", "👥", "各組")}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className={tab === "groups" ? "hidden lg:block" : ""}>{individual}</div>
        <div className={`lg:sticky lg:top-6 ${tab === "groups" ? "" : "hidden lg:block"}`}>{groups}</div>
      </div>
    </>
  );
}
