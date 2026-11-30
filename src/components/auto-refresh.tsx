"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// 回到畫面自動刷新（2026/11/24 使用者 iPhone 實測：從主畫面或 LINE 回來還停在舊資料）
// - 每次切回來（離開超過 15 秒）：重新抓這一頁的資料（router.refresh：首頁、排行榜、公告、紅點都在裡面），不整頁重載
// - 離開超過 30 分鐘：整頁重新載入，順便拿到最新版本
// - 正在打字、回報面板或其他視窗打開時先不刷新，等關掉再做，免得填到一半的東西不見
// 用量：每次切回來多一次伺服器畫面（約 0.1 秒 CPU），資料大多走共用暫存；離開不到 15 秒不算
const QUICK_MS = 15_000;
const RELOAD_MS = 30 * 60_000;

function busy(): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
  return !!document.querySelector('[role="dialog"],[role="alertdialog"]');
}

export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    let wait = 0;
    let pending: "refresh" | "reload" | null = null;

    const run = () => {
      clearTimeout(wait);
      if (!pending || document.visibilityState !== "visible") return;
      if (busy()) {
        wait = window.setTimeout(run, 2000); // 等打字、面板結束
        return;
      }
      const what = pending;
      pending = null;
      if (what === "reload") window.location.reload();
      else router.refresh();
    };

    const back = () => {
      if (!hiddenAt) return;
      const away = Date.now() - hiddenAt;
      hiddenAt = 0;
      if (away >= RELOAD_MS) pending = "reload";
      else if (away >= QUICK_MS && pending !== "reload") pending = "refresh";
      run();
    };
    const leave = () => {
      if (!hiddenAt) hiddenAt = Date.now();
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    // iPhone 從背景叫回來有時只給 pageshow（頁面從暫存拿出來）
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        if (!hiddenAt) hiddenAt = Date.now() - QUICK_MS;
        back();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", onShow);
    return () => {
      clearTimeout(wait);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", onShow);
    };
  }, [router]);
  return null;
}
