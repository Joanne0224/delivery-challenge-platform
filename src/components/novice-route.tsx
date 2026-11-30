import Link from "next/link";
import type { NoviceProgress } from "@/lib/novice";
import { formatDate } from "@/lib/uber-time";
import { Card, CardTitle } from "./ui";
import { Confetti } from "./confetti";

// 新手 80 趟「騎行路線」：小機車沿著路往前跑，每 20 趟一個站點；完成時灑彩帶
export function NoviceRoute({ p, target, memberId }: { p: NoviceProgress; target: number; memberId: string }) {
  const step = 20;
  const stations = Array.from({ length: Math.floor(target / step) + 1 }, (_, i) => i * step);
  const pct = Math.min(100, (p.done / target) * 100);
  const done = p.status === "done";

  return (
    <Card>
      <CardTitle icon="🗺️" aside={<Link prefetch={false} href="/setup" className="flex min-h-11 items-center rounded-full bg-bg px-4 text-sm font-bold text-ink/70">修改設定</Link>}>
        新手 {target} 趟
      </CardTitle>

      {p.status === "not_registered" ? (
        <div className="rounded-3xl bg-cream px-4 py-4">
          <p className="font-bold">🚦 還沒填 Uber 註冊日</p>
          <p className="mt-1 text-sm text-ink/70">註冊好之後按右上角「修改設定」補填，就會開始 20 天的旅程。</p>
        </div>
      ) : (
        <>
          {/* 路線 */}
          <div className="relative mx-2 mb-9 mt-10" aria-label={`已完成 ${p.done} 趟，共 ${target} 趟`} role="img">
            <div className="h-4 rounded-full bg-[repeating-linear-gradient(90deg,#E4E8EC_0_14px,#EEF1F4_14px_22px)]" />
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-dawn-from to-fire" style={{ width: `${pct}%` }} />
            {stations.map((s) => {
              const reached = p.done >= s;
              const left = (s / target) * 100;
              return (
                <div key={s} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%` }}>
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-black ring-4 ring-white ${
                      reached ? "bg-gold text-ink" : "bg-mist text-ink/40"
                    }`}
                  >
                    {s === target ? "🏁" : reached ? "★" : ""}
                  </span>
                  <span className="absolute left-1/2 top-8 -translate-x-1/2 font-game text-xs font-semibold text-ink/55">{s}</span>
                </div>
              );
            })}
            <span className="animate-bob absolute -top-9 text-3xl" style={{ left: `${pct}%` }} aria-hidden>
              🛵
            </span>
          </div>

          {done ? (
            <div className="animate-pop rounded-3xl bg-cream px-4 py-4 text-center">
              <p className="text-2xl font-black">🎉 已完成，記得跟關懷長說</p>
              <p className="mt-1 font-game text-lg font-semibold">
                {p.done} / {target} 趟
              </p>
              <Confetti onceKey={`novice-done-${memberId}`} />
            </div>
          ) : p.status === "expired" ? (
            <div className="rounded-3xl bg-bg px-4 py-4">
              <p className="font-bold">新手期限已過（截止 {formatDate(p.deadline!)}）</p>
              <p className="mt-1 text-sm text-ink/70">已完成 {p.done} 趟，繼續衝外送王！</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-center">
              <Mini bg="bg-mist" label="已完成" value={p.done} unit="趟" />
              <Mini bg="bg-cream" label="還差" value={p.remaining} unit="趟" />
              <Mini bg="bg-peach" label="每天要跑" value={p.perDay ?? 0} unit="趟" />
            </div>
          )}
          {p.deadline && !done && p.status !== "expired" && (
            <p className="mt-3 text-center text-sm font-bold text-ink/70">
              ⏳ 截止 {formatDate(p.deadline)}・還有 {p.daysLeft} 天
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-center text-xs text-ink/45">截止時間以 Uber App 為準・已完成＝起始趟數＋設定後的每日回報</p>
    </Card>
  );
}

function Mini({ bg, label, value, unit }: { bg: string; label: string; value: number; unit: string }) {
  return (
    <div className={`rounded-2xl ${bg} px-2 py-3`}>
      <p className="text-xs font-bold text-ink/60">{label}</p>
      <p className="font-game text-2xl font-bold leading-tight">
        {value}
        <span className="ml-0.5 text-xs font-bold text-ink/50">{unit}</span>
      </p>
    </div>
  );
}
