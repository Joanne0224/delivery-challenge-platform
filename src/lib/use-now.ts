"use client";

import { useEffect, useState } from "react";

// 每分鐘整點更新一次的「現在時間」（補填倒數用；2026/11/24）。只在手機上跑，不發請求
// 第一次畫面用伺服器給的時間（initial），避免伺服器和手機畫出來不一樣
export function useNowMinute(initial: number): number {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      timer = window.setTimeout(tick, 60_000 - (t % 60_000) + 50);
    };
    tick();
    // 從背景回來立刻更新（手機在背景時計時器會停）
    const onVisible = () => document.visibilityState === "visible" && (clearTimeout(timer), tick());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}
