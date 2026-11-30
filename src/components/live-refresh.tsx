"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// 排行榜自動更新（2026/11/21 使用者要求：保留每分鐘更新、最好即時，但要省用量）
// - 連上 Supabase Realtime：收到「排行榜已更新」的訊號 → 問版本號 → 有變才重新抓（router.refresh）
//   收到訊號後隨機等 0～3 秒再問，避免所有人同一秒一起來
// - 連不上 Realtime：退回每 60 秒問一次版本號；連上時也每 5 分鐘補問一次，防漏訊號
// - 頁面在背景或螢幕關閉：全部暫停、斷開連線；回到前景重新接上（重抓由 AutoRefresh 做）
const POLL_MS = 60_000;
const SAFETY_MS = 5 * 60_000;

export function LiveRefresh({ version, supabaseUrl, publicKey }: { version: string; supabaseUrl: string; publicKey: string }) {
  const router = useRouter();
  const current = useRef(version);
  useEffect(() => {
    current.current = version;
  }, [version]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    let live = false;
    let stopRealtime: (() => void) | null = null;
    let disposed = false;

    async function check() {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/leaderboard/version", { cache: "no-store" });
        if (!res.ok) return;
        const { v } = (await res.json()) as { v: string };
        if (v && v !== current.current) {
          current.current = v;
          router.refresh();
        }
      } catch {
        // 網路斷線：下一輪再試
      }
    }

    function schedule() {
      if (timer) clearInterval(timer);
      timer = setInterval(check, live ? SAFETY_MS : POLL_MS);
    }

    async function startRealtime() {
      try {
        const { createClient } = await import("@supabase/supabase-js");
        if (disposed || document.hidden) return;
        const client = createClient(supabaseUrl, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
        const channel = client
          .channel("leaderboard")
          .on("broadcast", { event: "updated" }, () => setTimeout(check, Math.random() * 3000))
          .subscribe((status) => {
            const ok = status === "SUBSCRIBED";
            if (ok !== live) {
              live = ok;
              schedule();
            }
          });
        stopRealtime = () => {
          void client.removeChannel(channel);
          client.realtime.disconnect();
        };
      } catch {
        live = false;
        schedule();
      }
    }

    function start() {
      schedule();
      void startRealtime();
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
      stopRealtime?.();
      stopRealtime = null;
      live = false;
    }
    function onVisibility() {
      // 回到前景時的重抓交給 AutoRefresh（auto-refresh.tsx），這裡只重新接上，免得同一次重抓兩遍
      if (document.hidden) stop();
      else start();
    }

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [router, supabaseUrl, publicKey]);

  return null;
}
