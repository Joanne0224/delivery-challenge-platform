"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { money, parseIncome } from "@/lib/earnings";
import { cleanDigits, selectAllOnFocus } from "@/lib/digits";
import { newRequestId } from "@/lib/offline-queue";
import type { ExtraPayload, SubmitState } from "@/lib/submit-types";
import { coverLabel, coverOptions, defaultCoverFrom, validCover } from "@/lib/subsidy";

export type ExtraItem = { id: number; date: string; amount: number; note: string; cover: string }; // date＝入帳日；cover＝補的兩週的第一個週一
type Day = { value: string; label: string };

async function post(payload: ExtraPayload): Promise<{ ok?: string; error?: string }> {
  try {
    const res = await fetch("/api/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request_id: newRequestId(), kind: "extra", retry: false, payload }),
      credentials: "same-origin",
    });
    if (res.status === 401) return { error: "登入過期了，請重新登入。" };
    const j = (await res.json().catch(() => ({}))) as SubmitState;
    if (!res.ok) return { error: j.error ?? "系統暫時連不上，請等一下再試。" };
    return { ok: j.ok };
  } catch {
    return { error: "網路不穩，沒有存成功，請等一下再試。" };
  }
}

// 💵 補貼／其他收入（2026/11/27 使用者要求）：每週卡片裡看、改、刪（新增在首頁工作卡，2026/11/28）；不算趟數、不影響排行
// 2026/11/28 算進「補的那兩週」：照兩週各自的外送時間比例分配進每週時薪（每天的時薪不含）；開跑前、沒有外送時間的部分只記金額
export function ExtraIncome({ items, days, readOnly }: { items: ExtraItem[]; days: Day[]; readOnly?: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState<{ id?: number; date: string; amount: string; note: string; cover: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [askDelete, setAskDelete] = useState<ExtraItem | null>(null);
  const label = (d: string) => days.find((x) => x.value === d)?.label ?? d;
  const amount = parseIncome(form?.amount);
  const amountOk = amount != null && !Number.isNaN(amount) && amount >= 1;

  async function save() {
    if (!form) return;
    setPending(true);
    setMsg({});
    const r = await post({ action: "save", id: form.id, date: form.date, amount: form.amount, note: form.note, cover: form.cover });
    setPending(false);
    setMsg(r);
    if (r.ok) {
      setForm(null);
      router.refresh();
    }
  }

  return (
    <div className="mt-3">
      {items.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {items.map((x) => (
            <li key={x.id} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-mint px-3 py-1.5 text-sm font-bold">
              <span className="min-w-0">
                {label(x.date)} 入帳・{x.note}
                <span className="block text-xs text-ink/60">補 {coverLabel(x.cover)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <b className="font-game text-base">{money(x.amount)}</b>
                {!readOnly && (
                  <>
                    <button type="button" onClick={() => (setMsg({}), setForm({ id: x.id, date: x.date, amount: String(x.amount), note: x.note, cover: x.cover }))} className="min-h-11 rounded-full bg-white px-3 font-extrabold">
                      改
                    </button>
                    <button type="button" onClick={() => setAskDelete(x)} className="min-h-11 rounded-full bg-white px-3 font-extrabold text-[#B23A2E]">
                      刪
                    </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* 新增只在首頁工作卡（2026/11/28 使用者要求，不要兩個地方都能新增）；這裡只能改、刪 */}
      {!readOnly && !form && !items.length && <p className="text-center text-xs font-bold text-ink/50">補貼在首頁工作卡「＋ 有補貼入帳？」填</p>}

      {form && (
        <div className="rounded-2xl bg-bg p-3">
          <p className="font-extrabold">改補貼／其他收入</p>
          <p className="text-xs font-bold text-ink/55">照補的那兩週外送時間比例，算進那兩週的時薪（每天的時薪不含）；不算趟數、不影響排行</p>
          <label className="mt-2 block text-sm font-extrabold" htmlFor="extra-date">
            入帳日
          </label>
          <select
            id="extra-date"
            value={form.date}
            // 換入帳日時，原本是預設的「入帳前兩週」（或選的那兩週對新日期不能選）就換成新日期的預設
            onChange={(e) => setForm({ ...form, date: e.target.value, cover: form.cover !== defaultCoverFrom(form.date) && validCover(e.target.value, form.cover) ? form.cover : defaultCoverFrom(e.target.value) })} className="min-h-12 w-full rounded-2xl bg-white px-3 font-bold">
            {days.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
          <label className="mt-2 block text-sm font-extrabold" htmlFor="extra-amount">
            金額
          </label>
          <div className="flex items-center gap-1 rounded-2xl bg-white px-3 ring-2 ring-transparent focus-within:ring-fire/50">
            <span className="font-game text-xl font-bold text-ink/50">$</span>
            <input
              id="extra-amount"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: cleanDigits(e.target.value, 7) })}
              onFocus={selectAllOnFocus}
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              className="min-h-12 w-full min-w-0 bg-transparent font-game text-xl font-bold outline-none"
            />
            <span className="shrink-0 text-sm font-bold text-ink/60">元</span>
          </div>
          <label className="mt-2 block text-sm font-extrabold" htmlFor="extra-cover">
            補哪兩週？
          </label>
          <select id="extra-cover" value={form.cover} onChange={(e) => setForm({ ...form, cover: e.target.value })} className="min-h-12 w-full rounded-2xl bg-white px-3 font-bold">
            {coverOptions(form.date).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="mt-2 block text-sm font-extrabold" htmlFor="extra-note">
            備註
          </label>
          <input id="extra-note" value={form.note} maxLength={40} onChange={(e) => setForm({ ...form, note: e.target.value })} className="min-h-12 w-full rounded-2xl bg-white px-3 font-bold outline-none focus:ring-2 focus:ring-fire/50" />
          {msg.error && (
            <p role="alert" className="mt-2 text-sm font-bold text-[#B23A2E]">
              {msg.error}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={pending || !amountOk} onClick={save} className="min-h-12 flex-1 rounded-full bg-fire px-4 text-lg font-extrabold text-white disabled:opacity-50">
              {pending ? "儲存中…" : "儲存"}
            </button>
            <button type="button" onClick={() => setForm(null)} className="min-h-12 rounded-full bg-white px-4 font-extrabold">
              取消
            </button>
          </div>
        </div>
      )}
      {!form && msg.ok && <p className="mt-1 text-center text-sm font-extrabold text-[#23743F]">{msg.ok}</p>}
      {!form && msg.error && (
        <p role="alert" className="mt-1 text-center text-sm font-bold text-[#B23A2E]">
          {msg.error}
        </p>
      )}

      <ConfirmDialog
        open={!!askDelete}
        icon="🗑️"
        title="刪掉這筆補貼？"
        confirmText="刪掉"
        danger
        onCancel={() => setAskDelete(null)}
        onConfirm={async () => {
          const x = askDelete!;
          setAskDelete(null);
          const r = await post({ action: "delete", id: x.id });
          setMsg(r);
          if (r.ok) router.refresh();
        }}
      >
        {askDelete && `${label(askDelete.date)}・${askDelete.note} ${money(askDelete.amount)}`}
      </ConfirmDialog>
    </div>
  );
}
