"use client";

import { useState } from "react";
import { claimAction, registerAction, type ClaimState, type RegisterState } from "./login-actions";
import { useFormAction } from "@/lib/use-form-action";
import { Button, ErrorText, Input, Label } from "@/components/ui";

type Claimable = { id: string; nickname: string; group: string };

// 「找不到自己？」整張卡都可以點（2026/11/20 使用者要求）
// - 補全名：分組上只有暱稱的人，點自己的暱稱補全名＋手機（寫回原本那筆）
// - 新建一筆：管理員打開「開放註冊」時才顯示
export default function FindMe({ claimables, registerOpen }: { claimables: Claimable[]; registerOpen: boolean }) {
  const [claim, onClaim, claiming] = useFormAction<ClaimState>(claimAction, {});
  const [reg, onRegister, registering] = useFormAction<RegisterState>(registerAction, {});
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const isOpen = open || !!claim.error || !!reg.error;
  const current = claimables.find((c) => c.id === (picked ?? claim.memberId));

  if (!claimables.length && !registerOpen) return null;

  return (
    <section className="overflow-hidden rounded-[28px] bg-white shadow-[var(--shadow-soft)]">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
        className="flex min-h-16 w-full items-center gap-3 px-5 py-4 text-left transition active:bg-bg"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-peach text-2xl" aria-hidden>
          🔍
        </span>
        <span className="flex-1">
          <span className="block text-lg font-extrabold">找不到自己？</span>
          <span className="block text-sm text-ink/60">名單上只有暱稱、或沒填報名表的，點這裡</span>
        </span>
        <span className={`text-xl text-ink/40 transition ${isOpen ? "rotate-90" : ""}`} aria-hidden>
          ›
        </span>
      </button>

      {isOpen && (
        <div className="animate-rise space-y-5 px-5 pb-5">
          {claimables.length > 0 && (
            <div>
              <p className="font-bold">點選你的暱稱，補上全名和手機：</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {claimables.map((c) => {
                  const on = current?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPicked(c.id)}
                      className={`min-h-14 rounded-2xl px-4 py-2 text-left transition active:scale-95 ${on ? "bg-fire text-white shadow-[var(--shadow-pop)]" : "bg-bg hover:bg-peach"}`}
                    >
                      <span className="block font-extrabold">{c.nickname}</span>
                      <span className={`block text-xs font-bold ${on ? "text-white" : "text-ink/55"}`}>{c.group}</span>
                    </button>
                  );
                })}
              </div>

              {current && (
                <form onSubmit={onClaim} className="animate-rise mt-4 space-y-3 rounded-3xl bg-peach/60 p-4">
                  <input type="hidden" name="member_id" value={current.id} />
                  <p className="font-extrabold">
                    我是「{current.nickname}」（{current.group}）
                  </p>
                  <label className="block">
                    <Label>全名</Label>
                    <Input name="name" autoComplete="name" placeholder="中文全名，例：王小明" defaultValue={claim.name} required className="bg-white" />
                  </label>
                  <label className="block">
                    <Label>手機號碼</Label>
                    <Input name="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="0912345678" defaultValue={claim.phone} required className="bg-white" />
                  </label>
                  <p className="text-xs text-ink/60">送出後就能登入，「{current.nickname}」之後也能用來登入。手機一旦送出就鎖住，要改請在群組留言並 @管理員。</p>
                  <ErrorText>{claim.error}</ErrorText>
                  <Button disabled={claiming}>{claiming ? "送出中…" : "送出"}</Button>
                </form>
              )}
            </div>
          )}

          {registerOpen && (
            <div className={claimables.length ? "border-t-2 border-dashed border-bg pt-5" : ""}>
              <p className="font-extrabold">沒填外送報名表、第一次使用？</p>
              <p className="text-sm text-ink/60">請使用全名＋手機號碼註冊</p>
              <form onSubmit={onRegister} className="mt-3 space-y-3">
                <label className="block">
                  <Label>全名</Label>
                  <Input name="name" autoComplete="name" placeholder="中文全名，例：王小明" defaultValue={reg.name} required />
                </label>
                <label className="block">
                  <Label>手機號碼</Label>
                  <Input name="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="0912345678" defaultValue={reg.phone} required />
                </label>
                <p className="text-xs text-ink/60">註冊後先放在「待分組」，管理員確認後會幫你分組。</p>
                <ErrorText>{reg.error}</ErrorText>
                <Button disabled={registering}>{registering ? "註冊中…" : "註冊"}</Button>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
