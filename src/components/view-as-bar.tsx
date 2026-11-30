"use client";

import { useEffect, useState } from "react";

// 看學員時頁首下面的提示條＋【回到我自己】；所有表單送出都擋下，只能看（2026/11/23）
export function ViewAsBar({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(false);

  useEffect(() => {
    const block = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setNote(true);
    };
    window.addEventListener("submit", block, true);
    return () => window.removeEventListener("submit", block, true);
  }, []);

  async function leave() {
    setBusy(true);
    await fetch("/api/view-as", { method: "DELETE", credentials: "same-origin" }).catch(() => undefined);
    window.location.href = "/view-as";
  }

  return (
    <div role="status" data-view-as className="bg-mist px-4 py-2 text-ink shadow-md">
      {/* 預覽時藏起來：登出、公告的「我看過了」 */}
      <style>{".logout-btn,.ann-read-btn{display:none!important}"}</style>
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold">👀 預覽中：{name} 的畫面（只能看）</p>
        <button type="button" disabled={busy} onClick={leave} className="min-h-11 rounded-full bg-fire px-4 text-sm font-black text-white disabled:opacity-60">
          {busy ? "回去中…" : "回到我自己"}
        </button>
      </div>
      {note && <p className="mx-auto mt-1 max-w-[1200px] text-sm font-bold">預覽中只能看，不能改。</p>}
    </div>
  );
}
