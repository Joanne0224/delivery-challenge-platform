"use client";

import { useState } from "react";

type Item = { text: string; count: number };

// 📋 複製提醒名單（2026/11/25）：兩個選項「還沒回報」「收入未填」，先看文字再按複製，貼到 LINE
export function ReminderCopy({ unreported, income }: { unreported: Item; income: Item }) {
  const [kind, setKind] = useState<"unreported" | "income">("unreported");
  const [copied, setCopied] = useState(false);
  const item = kind === "unreported" ? unreported : income;

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.text);
    } catch {
      // 舊手機不支援 clipboard：用隱藏的文字框複製
      const ta = document.createElement("textarea");
      ta.value = item.text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const tab = (k: typeof kind, label: string, n: number) => (
    <button
      type="button"
      aria-pressed={kind === k}
      onClick={() => {
        setKind(k);
        setCopied(false);
      }}
      className={`min-h-11 flex-1 rounded-full px-3 text-sm font-extrabold ${kind === k ? "bg-fire text-white" : "bg-bg text-ink"}`}
    >
      {label}（{n} 人）
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {tab("unreported", "還沒回報", unreported.count)}
        {tab("income", "收入未填", income.count)}
      </div>
      <p className="text-xs font-bold text-ink/60">
        {kind === "unreported" ? "這個 Uber 週一趟都還沒回報的學員" : "這週有外送時間、但外送收入是 0 或沒填的學員"}・只有全名、沒有電話・不含示範帳號
      </p>
      <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-bg px-4 py-3 font-sans text-sm font-bold leading-relaxed">{item.text}</pre>
      <button type="button" onClick={copy} className="btn-3d min-h-12 w-full rounded-full bg-fire text-lg font-black text-white">
        {copied ? "✓ 已複製，可以貼到 LINE 了" : "📋 複製這段文字"}
      </button>
    </div>
  );
}
