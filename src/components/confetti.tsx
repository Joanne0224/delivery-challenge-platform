"use client";

import { useEffect, useState, type CSSProperties } from "react";

const COLORS = ["#EE6A2A", "#FFC21A", "#FFE1CC", "#F4B92E", "#3F8FDB", "#3FAE6B", "#FFFFFF"];

// 灑彩帶。onceKey 有值時，同一支手機只灑一次（例：完成 80 趟）
export function Confetti({ count = 70, onceKey }: { count?: number; onceKey?: string }) {
  const [pieces, setPieces] = useState<CSSProperties[] | null>(null);

  useEffect(() => {
    if (onceKey) {
      try {
        if (localStorage.getItem(onceKey)) return;
        localStorage.setItem(onceKey, "1");
      } catch {
        // 無痕模式等存不了就照灑
      }
    }
    setPieces(
      Array.from({ length: count }, (_, i) => ({
        left: `${Math.random() * 100}vw`,
        background: COLORS[i % COLORS.length],
        ["--drift" as string]: `${(Math.random() - 0.5) * 30}vw`,
        ["--spin" as string]: `${Math.random() * 900 - 450}deg`,
        ["--dur" as string]: `${2.2 + Math.random() * 1.6}s`,
        ["--delay" as string]: `${Math.random() * 0.5}s`,
        borderRadius: i % 3 === 0 ? "50%" : "2px",
      })),
    );
    const t = setTimeout(() => setPieces(null), 4500);
    return () => clearTimeout(t);
  }, [count, onceKey]);

  if (!pieces) return null;
  return (
    <div aria-hidden>
      {pieces.map((style, i) => (
        <span key={i} className="confetti-piece" style={style} />
      ))}
    </div>
  );
}
