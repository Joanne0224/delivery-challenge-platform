"use client";

import { useEffect, useState, type RefObject } from "react";
import { covers, type Box } from "./fab-position";
import { useScrollAway } from "./scroll-away";

// 右下角圓鈕（📢 公告、❓ 小騎士）固定不動（2026/11/24 使用者要求）；
// 只有蓋到「＋ 回報一筆」或輸入框時先淡出、點不到，捲開就回來
export const NARROW = 536; // 跟 globals.css 的 536px 一致：比這窄才有 📢 圓鈕
const AVOID = '[data-fab-avoid],input:not([type="hidden"]),textarea,select';

function avoidBoxes(): Box[] {
  const out: Box[] = [];
  document.querySelectorAll<HTMLElement>(AVOID).forEach((el) => {
    if (el.closest("[data-fab]")) return;
    const r = el.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  });
  return out;
}

// 2026/11/25：另外往下捲時也淡出（scroll-away.ts），往上捲或停下來約 1 秒後回來
// moving：按鈕正在動（小騎士騎車中），位置一直變，每 150 毫秒再算一次；淡出時動畫照跑（2026/11/24）
export function useFabHide(ref: RefObject<HTMLElement | null>, moving = false): boolean {
  const [hidden, setHidden] = useState(false);
  const away = useScrollAway();
  useEffect(() => {
    let raf = 0;
    const check = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = ref.current;
        // 面板、確認卡開著時它們蓋在圓鈕上面，不用算
        if (!el || document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
        const r = el.getBoundingClientRect();
        if (!r.width) return; // 這個寬度不顯示（例：電腦版的 📢 圓鈕）
        const next = covers({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }, avoidBoxes());
        setHidden((h) => (h === next ? h : next));
      });
    };
    check();
    void document.fonts?.ready.then(check);
    const settle = window.setTimeout(check, 600);
    const tick = moving ? window.setInterval(check, 150) : 0;
    window.addEventListener("scroll", check, { passive: true, capture: true });
    window.addEventListener("resize", check);
    window.visualViewport?.addEventListener("resize", check);
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    const ro = new ResizeObserver(check);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      clearInterval(tick);
      window.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
      window.visualViewport?.removeEventListener("resize", check);
      mo.disconnect();
      ro.disconnect();
    };
  }, [ref, moving]);
  return hidden || away;
}
