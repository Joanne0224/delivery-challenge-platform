"use client";

import { useState } from "react";
import { saveSetupAction, type SetupMode, type SetupState } from "./actions";
import { useFormAction } from "@/lib/use-form-action";
import { cleanDigits, selectAllOnFocus } from "@/lib/digits";
import { Button, Card, CardTitle, ErrorText, Input, Label } from "@/components/ui";

type Props = {
  defaults: { mode: SetupMode; registeredOn: string | null; startTrips: number | null };
  today: string;
  noviceAsOfLabel: string; // 「11/19（四）昨天」：選新手時，起始趟數算到哪天
  isEdit: boolean;
};

const OPTIONS: { mode: SetupMode; icon: string; title: string; sub: string; bg: string }[] = [
  { mode: "prior", icon: "🛵", title: "之前註冊過 Uber", sub: "不追蹤新手 80 趟", bg: "bg-mist" },
  { mode: "novice", icon: "🌱", title: "我是新手", sub: "填註冊日和到昨天為止的趟數，追蹤 20 天 80 趟", bg: "bg-cream" },
  { mode: "unregistered", icon: "🚦", title: "我還沒註冊 Uber", sub: "註冊好之後再回來改成「我是新手」", bg: "bg-peach" },
];

// 首次設定／我的設定：三選一（2026/11/20 使用者要求）
export default function SetupForm({ defaults, today, noviceAsOfLabel, isEdit }: Props) {
  const [state, onSubmit, pending] = useFormAction<SetupState>(saveSetupAction, {});
  const [mode, setMode] = useState<SetupMode>(defaults.mode);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Card>
        <CardTitle icon="🛵">你的 Uber 狀態</CardTitle>
        <div className="space-y-2.5" role="radiogroup" aria-label="你的 Uber 狀態">
          {OPTIONS.map((o) => {
            const on = mode === o.mode;
            return (
              <label
                key={o.mode}
                className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-3xl px-4 py-3 transition active:scale-[0.99] ${on ? `${o.bg} ring-3 ring-fire` : "bg-bg"}`}
              >
                <input type="radio" name="mode" value={o.mode} checked={on} onChange={() => setMode(o.mode)} className="sr-only" />
                <span className="text-3xl" aria-hidden>
                  {o.icon}
                </span>
                <span className="flex-1">
                  <span className="block text-lg font-extrabold">{o.title}</span>
                  <span className="block text-sm text-ink/60">{o.sub}</span>
                </span>
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-black ${on ? "bg-fire text-white" : "bg-white text-transparent"}`} aria-hidden>
                  ✓
                </span>
              </label>
            );
          })}
        </div>

        {mode === "novice" && (
          <div className="animate-rise mt-4 space-y-4 rounded-3xl bg-cream/60 p-4">
            <label className="block">
              <Label>📅 Uber 註冊日</Label>
              <Input type="date" name="registered_on" max={today} defaultValue={defaults.registeredOn ?? ""} required className="bg-white" />
            </label>
            <label className="block">
              <Label>🏁 到 {noviceAsOfLabel} 為止，已完成幾趟？</Label>
              <Input type="text" name="start_trips" inputMode="numeric" pattern="[0-9]*" placeholder="0" defaultValue={defaults.startTrips ?? 0} onFocus={selectAllOnFocus} onChange={(e) => (e.currentTarget.value = cleanDigits(e.currentTarget.value, 4))} required className="bg-white font-game text-2xl" />
              <span className="mt-1.5 block text-sm text-ink/60">只算到這一天；之後跑的用「每日回報」填，才不會算兩次。</span>
            </label>
          </div>
        )}
      </Card>

      <ErrorText>{state.error}</ErrorText>
      <Button disabled={pending}>{pending ? "儲存中…" : isEdit ? "儲存設定" : "完成設定，出發！🛵"}</Button>
    </form>
  );
}
