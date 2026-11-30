"use client";

import { useState } from "react";
import { ErrorText, Input } from "@/components/ui";

export type ViewPerson = { id: string; name: string; group: string; test: boolean };

// 打名字找學員，點了就用他的畫面瀏覽
export function ViewAsPicker({ people }: { people: ViewPerson[] }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const key = q.trim();
  const found = key ? people.filter((p) => p.name.includes(key)).slice(0, 12) : [];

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

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block font-bold">輸入學員名字</span>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="打名字搜尋" autoFocus />
      </label>
      <ErrorText>{error}</ErrorText>
      {key && found.length === 0 && <p className="rounded-2xl bg-bg px-4 py-3 font-bold text-ink/65">找不到這個名字</p>}
      <ul className="space-y-2">
        {found.map((p) => (
          <li key={p.id}>
            <button type="button" disabled={!!busy} onClick={() => pick(p.id)} className="flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl bg-bg px-4 py-2 text-left font-extrabold transition active:scale-[0.99] disabled:opacity-60">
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
    </div>
  );
}
