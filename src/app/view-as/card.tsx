"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import type { ViewPerson } from "./picker";

// 管理員首頁的「看學員」卡（2026/11/23）：不用換頁，打名字直接看
export function ViewAsCard({ people, icon }: { people: ViewPerson[]; icon: ReactNode }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const key = q.trim();
  const found = key ? people.filter((p) => p.name.includes(key)).slice(0, 6) : [];

  async function pick(id: string) {
    setBusy(id);
    setError("");
    try {
      const res = await fetch("/api/view-as", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }), credentials: "same-origin" });
      if (res.ok) {
        window.location.href = "/me";
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error ?? "現在打不開，請再試一次。");
    } catch {
      setError("網路不穩，請再試一次。");
    }
    setBusy(null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (found.length === 1) void pick(found[0].id);
    else if (key && !found.length) setError("找不到這個名字");
  }

  return (
    <section className="col-span-2 rounded-[22px] bg-white p-3.5 shadow-[var(--shadow-soft)] md:p-4">
      <Link prefetch={false} href="/view-as" className="flex min-h-14 items-center gap-3">
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-black leading-tight md:text-xl">看學員</span>
          <span className="mt-0.5 block text-[13px] font-bold leading-snug text-ink/70 md:text-sm">免登入看別人的頁面，只能看不能改</span>
        </span>
        <span className="text-xl font-black text-ink/50" aria-hidden>
          ›
        </span>
      </Link>
      <form onSubmit={onSubmit} className="mt-2 flex gap-2">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setError("");
          }}
          placeholder="打名字直接看"
          aria-label="打學員名字直接看"
          className="min-h-12 w-full min-w-0 rounded-2xl bg-bg px-4 text-base font-bold text-ink outline-none ring-2 ring-transparent placeholder:text-ink/50 focus:bg-white focus:ring-fire/50"
        />
        <button type="submit" aria-label="搜尋學員" disabled={!!busy} className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-fire text-white disabled:opacity-60">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
            <circle cx="10.500" cy="10.500" r="6.500" />
            <path d="m16 16 4.500 4.500" />
          </svg>
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-[#B23A2A]">
          {error}
        </p>
      )}
      {found.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {found.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={!!busy} onClick={() => pick(p.id)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl bg-bg px-4 text-left font-extrabold disabled:opacity-60">
                <span>
                  {p.name}
                  <span className="ml-2 text-sm font-bold text-ink/65">
                    {p.group}
                    {p.test ? "・示範" : ""}
                  </span>
                </span>
                <span className="shrink-0 text-fire-dark">{busy === p.id ? "打開中…" : "看畫面 ›"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
