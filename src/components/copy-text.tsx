"use client";

import { useState } from "react";

// 看文字＋一鍵複製（貼到 LINE 用）；舊手機不支援 clipboard 時用隱藏文字框複製
export function CopyText({ text, note, label = "📋 複製這段文字" }: { text: string; note?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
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
  return (
    <div className="space-y-3">
      <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-bg px-4 py-3 font-sans text-sm font-bold leading-relaxed">{text}</pre>
      {note && <p className="text-xs font-bold text-ink/55">{note}</p>}
      <button type="button" onClick={copy} className="btn-3d min-h-12 w-full rounded-full bg-fire text-lg font-black text-white">
        {copied ? "✓ 已複製，可以貼到 LINE 了" : label}
      </button>
    </div>
  );
}
