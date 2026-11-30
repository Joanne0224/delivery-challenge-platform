"use client";

import { useEffect } from "react";

// 🎥 錄影模式（2026/11/28，11/29 改成框）：示範帳號每點一下，用紅色圓角框框住被點的按鈕、輸入框、連結或卡片，
// 停 1 秒再 0.3 秒淡出；畫面捲動時框跟著元素走；被點的東西不見了就直接淡出。點到大區塊時框最近一層可以點的元素。
// 只有示範帳號（is_test）才會載入這個元件，學員完全不受影響；全部在手機上跑，不發請求
const CLICKABLE =
  "button, a[href], input:not([type=hidden]), select, textarea, summary, label, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch], [tabindex]:not([tabindex='-1'])";
const GAP = 6; // 元素外面留的空隙
const LINE = 5; // 框線粗細
const HOLD = 1000;
const FADE = 300;

export function TapMarks() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target.closest(CLICKABLE) : null;
      if (!target || target.closest("[data-tap-mark]")) return; // 沒點到可以點的東西就不畫
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
      const d = document.createElement("div");
      d.className = "tap-mark";
      d.dataset.tapMark = "";
      // 外框跟元素同心：元素圓角＋留白＋框線
      d.style.borderRadius = `${radius > 0 ? radius + GAP + LINE : LINE + 2}px`;
      let last = target.getBoundingClientRect();
      let end = performance.now() + HOLD + FADE;
      let gone = false;
      const place = () => {
        const r = target.isConnected ? target.getBoundingClientRect() : null;
        if (r && (r.width || r.height)) last = r;
        else if (!gone) {
          // 點完按鈕就被拿掉或藏起來（例如換成編輯表單）：框停在原地直接淡出，不要框著空白
          gone = true;
          end = performance.now() + FADE;
          d.style.animation = "none";
          d.style.transition = `opacity ${FADE}ms linear`;
          requestAnimationFrame(() => (d.style.opacity = "0"));
        }
        const pad = GAP + LINE;
        d.style.left = `${last.left - pad}px`;
        d.style.top = `${last.top - pad}px`;
        d.style.width = `${last.width + pad * 2}px`;
        d.style.height = `${last.height + pad * 2}px`;
      };
      place();
      document.body.appendChild(d);
      const tick = () => {
        if (performance.now() >= end) return d.remove();
        place();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    window.addEventListener("pointerdown", on, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", on, { capture: true });
  }, []);
  return null;
}
