"use client";

import { useActionState } from "react";
import { saveLimitsAction, type LimitsState } from "./actions";
import { Button, ErrorText, Input, OkText } from "@/components/ui";
import type { AlertLimits } from "@/lib/anomaly";

const FIELDS: { key: keyof AlertLimits; label: string; unit: string }[] = [
  { key: "slot_trips", label: "單一時段超過", unit: "趟" },
  { key: "day_trips", label: "單日超過", unit: "趟" },
  { key: "uber_hours", label: "外送時間超過", unit: "小時" },
  { key: "total_hours", label: "外送＋本業超過", unit: "小時" },
  { key: "rate_high", label: "時薪超過", unit: "元" },
  { key: "rate_low", label: "時薪低於", unit: "元" },
];

export function LimitsForm({ limits }: { limits: AlertLimits }) {
  const [state, action, pending] = useActionState<LimitsState, FormData>(saveLimitsAction, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 block font-bold">
              {f.label}（{f.unit}）
            </span>
            <Input name={f.key} type="number" inputMode="numeric" min={1} defaultValue={limits[f.key]} required />
          </label>
        ))}
      </div>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <Button disabled={pending}>{pending ? "儲存中…" : "儲存門檻"}</Button>
    </form>
  );
}
