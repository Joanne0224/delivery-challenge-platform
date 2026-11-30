"use client";

import { useSyncExternalStore } from "react";

// 往下捲時讓右下角圓鈕（📢、❓ 小騎士）淡出，往上捲或停下來約 1 秒後再出現（2026/11/25 使用者選的做法）。
// 兩顆共用同一個狀態，才會一起淡出、一起回來。全部在手機上算，不發請求。
// 防閃：往下累積 12px 才淡出、往上累積 6px 才回來；頁面最上面一段不淡出；iPhone 橡皮筋回彈不算。
const DOWN = 12;
const UP = 6;
const REST_MS = 1000;
const TOP = 40;

export function nextAway(away: boolean, acc: number, y: number): boolean {
  if (y <= TOP) return false;
  if (acc >= DOWN) return true;
  if (acc <= -UP) return false;
  return away;
}

let away = false;
let started = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  if (v === away) return;
  away = v;
  subs.forEach((f) => f());
};

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  let lastY = window.scrollY;
  let acc = 0;
  let rest = 0;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = Math.min(Math.max(window.scrollY, 0), Math.max(max, 0)); // 回彈不算
    const dy = y - lastY;
    lastY = y;
    if (!dy) return;
    // 換方向就重新累積
    acc = Math.sign(dy) === Math.sign(acc) ? acc + dy : dy;
    if (!document.querySelector('[role="dialog"],[role="alertdialog"]')) set(nextAway(away, acc, y));
    clearTimeout(rest);
    rest = window.setTimeout(() => {
      acc = 0;
      set(false);
    }, REST_MS);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
}

function subscribe(f: () => void) {
  start();
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export function useScrollAway(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => away,
    () => false,
  );
}
