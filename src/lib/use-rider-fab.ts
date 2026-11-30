"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { canRide, rideDistance, rideDuration, RIDE_SPEED, type Box } from "./rider-place";
import { useFabHide } from "./use-fab-hide";

// ❓ 問號小騎士（2026/11/24 使用者 iPhone 實測後改）：
// - 固定在右下角；手機上登入後停在 📢 公告鈕正上方（位置全在 globals.css 的 .help-fab，不用 JS 改位置）
// - 每次打開頁面 5 秒後慢慢騎一趟（往左再回來），之後停著不動；騎行用 CSS transform 動畫（.rider-riding）
// - 打字、捲動、視窗打開、在背景、減少動態效果時不開始騎
// - 騎到一半捲動頁面：繼續騎（2026/11/24 使用者要求，不能中斷、不能跳回原位）
// - 騎到一半打字（鍵盤打開）或回報面板、視窗打開：停下來，從當下位置用同樣速度慢慢騎回原位（CSS transition）
// - 會蓋到「＋ 回報一筆」或輸入框時淡出、按不到，但動畫照跑（use-fab-hide.ts）
// 全部在手機上算，不發任何請求
const RIDE_AFTER = 5000;
const RETRY = 2000;
const GIVE_UP = 30_000; // 一直沒機會騎（一直在打字、捲動）就不騎了
const HARD = '[data-fab-avoid],input:not([type="hidden"]),textarea,select,.ann-fab';

function boxes(selector: string): Box[] {
  const out: Box[] = [];
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    if (el.closest(".help-fab") || getComputedStyle(el).visibility === "hidden") return;
    const r = el.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  });
  return out;
}

const modalOpen = () => !!document.querySelector('[role="dialog"],[role="alertdialog"]');

function isTyping(): boolean {
  const a = document.activeElement as HTMLElement | null;
  if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
  const vv = window.visualViewport;
  return !!vv && vv.height < window.innerHeight * 0.8; // 鍵盤打開
}

export function useRiderFab() {
  const ref = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const riding = useRef(false);
  const tap = useRef<() => void>(() => {}); // 按下小騎士要做的事（元件每次畫面更新時放進來）
  const skipUntil = useRef(0);
  const skipClick = () => Date.now() < skipUntil.current;
  const [moving, setMoving] = useState(false); // 騎車或騎回原位中：淡出判斷要一直算
  const hidden = useFabHide(ref, moving);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    const started = Date.now();
    let back = 0;
    const waddle = (on: boolean) => el.querySelector(".rider-bounce")?.classList.toggle("rider-waddling", on);
    const clean = () => {
      clearTimeout(back);
      el.style.transition = "";
      el.style.transform = "";
      el.classList.remove("rider-riding", "rider-paused");
      waddle(false);
      riding.current = false;
      setMoving(false);
    };
    // 馬上停（騎完、按下去、離開頁面）
    const stop = () => {
      clearTimeout(timer);
      if (riding.current) clean();
    };
    // 慢慢騎回原位：從現在的位置接著用 transition 滑回去，不瞬間跳
    const rideHome = () => {
      clearTimeout(timer);
      if (!riding.current || el.style.transition) return;
      const x = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
      el.classList.remove("rider-riding", "rider-paused");
      el.style.transform = `translateX(${x}px)`;
      void el.offsetWidth; // 先停在現在的位置，再開始滑
      const ms = Math.max(400, (Math.abs(x) / RIDE_SPEED) * 1000);
      el.style.transition = `transform ${ms}ms ease-out, opacity 300ms ease-out`;
      el.style.transform = "translateX(0)";
      back = window.setTimeout(clean, ms + 100);
    };

    const tryRide = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const ok = canRide({
        reduced: false,
        pageHidden: document.visibilityState !== "visible",
        typing: isTyping(),
        scrolling: false, // 捲動中也可以開始騎（2026/11/24）
        modal: modalOpen(),
      });
      const r = el.getBoundingClientRect();
      if (!ok || !r.width || el.getAttribute("aria-hidden") === "true") {
        if (Date.now() - started < GIVE_UP) timer = window.setTimeout(tryRide, RETRY);
        return;
      }
      const d = rideDistance(boxes(HARD), { left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      if (!d) return;
      el.style.setProperty("--ride-x", `${-d}px`);
      el.style.setProperty("--ride-dur", `${rideDuration(d)}ms`);
      riding.current = true;
      setMoving(true);
      el.classList.add("rider-riding");
      waddle(true);
    };

    const onEnd = (e: AnimationEvent) => {
      if (e.animationName === "rider-ride") stop();
    };
    const onTyping = () => {
      if (riding.current && isTyping()) rideHome();
    };
    const onFocus = () => setTimeout(onTyping, 0);
    const onVisible = () => document.visibilityState !== "visible" && stop();
    const mo = new MutationObserver(() => riding.current && modalOpen() && rideHome());

    // 騎到一半被點：手指一碰到就停住，放開時直接打開教學（按鈕在動，瀏覽器的 click 可能落到別的地方）
    let pressed = false;
    const onPress = () => {
      if (!riding.current || el.style.transition) return;
      pressed = true;
      el.classList.add("rider-paused");
    };
    const onRelease = () => {
      if (!pressed) return;
      pressed = false;
      stop();
      skipUntil.current = Date.now() + 500;
      tap.current();
    };
    const onCancel = () => {
      pressed = false;
      stop();
    };

    timer = window.setTimeout(tryRide, RIDE_AFTER);
    el.addEventListener("animationend", onEnd);
    el.addEventListener("pointerdown", onPress);
    el.addEventListener("pointerup", onRelease);
    el.addEventListener("pointercancel", onCancel);
    window.visualViewport?.addEventListener("resize", onTyping);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      stop();
      el.removeEventListener("animationend", onEnd);
      el.removeEventListener("pointerdown", onPress);
      el.removeEventListener("pointerup", onRelease);
      el.removeEventListener("pointercancel", onCancel);
      window.visualViewport?.removeEventListener("resize", onTyping);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      mo.disconnect();
    };
  }, [pathname]);

  return { ref, hidden, tap, skipClick };
}
