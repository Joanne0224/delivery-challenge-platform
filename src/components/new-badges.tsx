"use client";

import { useEffect, useState } from "react";
import type { NewBadge } from "@/lib/badges";
import { BadgeArtSvg } from "./badge-art";
import { markBadgesSeen, useBadgeOwner } from "./badge-seen";

// 🎉 拿到新徽章！（2026/11/25）：放在慶祝卡裡。徽章從小放大彈出、金色星星閃、下面寫名稱和一句鼓勵；
// 一次拿到兩枚以上就依序顯示（每 2.6 秒換下一枚，也可以點圓點切換）。
// 開了「減少動態效果」的人：只顯示卡片，不彈、不閃、不自動換（globals.css 的 .badge-pop、.badge-star 會停掉）
export function NewBadges({ badges, heading = true }: { badges: NewBadge[]; heading?: boolean }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  const owner = useBadgeOwner();
  // 在慶祝卡看過的就記起來，首頁不會再補跳
  useEffect(() => markBadgesSeen(owner, badges.map((b) => b.id)), [owner, badges]);
  useEffect(() => {
    if (reduce || badges.length < 2 || i >= badges.length - 1) return;
    const t = setTimeout(() => setI((x) => x + 1), 2600);
    return () => clearTimeout(t);
  }, [i, badges.length, reduce]);
  if (!badges.length) return null;
  const b = badges[Math.min(i, badges.length - 1)];
  return (
    <section className="rounded-2xl bg-gradient-to-b from-[#FFF3C4] to-[#FFE2B8] px-3 pb-3 pt-2.5" aria-live="polite">
      {heading ? (
        <p className="font-black">🎉 拿到新徽章！{badges.length > 1 && <span className="ml-1 text-sm text-ink/60">（{i + 1}／{badges.length}）</span>}</p>
      ) : (
        badges.length > 1 && <p className="text-sm font-black text-ink/60">第 {i + 1}／{badges.length} 枚</p>
      )}
      <div key={b.id} className="relative mx-auto mt-1 w-fit">
        <span className="badge-star absolute -left-4 top-3 text-xl text-[#F2B705]" aria-hidden>✦</span>
        <span className="badge-star absolute -right-3 top-0 text-2xl text-[#F2B705] [animation-delay:.35s]" aria-hidden>✦</span>
        <span className="badge-star absolute -right-5 bottom-8 text-base text-[#F2B705] [animation-delay:.7s]" aria-hidden>✦</span>
        <BadgeArtSvg art={b.art} earned className="badge-pop size-28 drop-shadow-[0_6px_10px_rgb(238_106_42/0.35)]" />
      </div>
      <p key={`${b.id}-t`} className="badge-fade text-lg font-black">{b.title}</p>
      <p key={`${b.id}-c`} className="badge-fade text-sm font-extrabold text-ink/75">{b.cheer}</p>
      {badges.length > 1 && (
        <div className="mt-2 flex justify-center gap-1.5">
          {badges.map((x, n) => (
            <button key={x.id} type="button" aria-label={`看第 ${n + 1} 枚`} onClick={() => setI(n)} className="flex size-6 items-center justify-center">
              <span className={`block size-2.5 rounded-full ${n === i ? "bg-fire" : "bg-ink/20"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(m.matches);
    const on = () => setReduce(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}
