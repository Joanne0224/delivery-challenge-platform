"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadQueue, newRequestId, saveQueue, upsertQueue, type QueueItem } from "@/lib/offline-queue";
import type { AnyPayload, Celebrate, PunchPayload, ReportPayload, SubmitBody, SubmitKind, SubmitState } from "@/lib/submit-types";

export type SendResult =
  | { type: "ok"; state: SubmitState }
  | { type: "queued" } // 網路不穩，已暫存
  | { type: "rejected"; error: string } // 伺服器不收（例：超過補填期限）
  | { type: "auth" } // 登入過期
  | { type: "offline" }; // 刪除這類動作不暫存

type Posted = { type: "ok"; state: SubmitState } | { type: "rejected"; error: string } | { type: "auth" } | { type: "network" };

async function post(body: SubmitBody): Promise<Posted> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetch("/api/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal, credentials: "same-origin" });
    if (res.status === 401) return { type: "auth" };
    if (res.status === 422 || res.status === 403) {
      const j = (await res.json().catch(() => ({}))) as SubmitState;
      return { type: "rejected", error: j.error ?? "這筆送不出去，請重新填一次。" };
    }
    if (!res.ok) return { type: "network" };
    return { type: "ok", state: (await res.json()) as SubmitState };
  } catch {
    return { type: "network" };
  } finally {
    clearTimeout(timer);
  }
}

// 回報、工作卡的送出：失敗先暫存在手機，網路恢復或下次打開時用同一個編號重送
export function useSubmitQueue(memberId: string, onCelebrate: (c: Celebrate) => void) {
  const router = useRouter();
  const [items, setItemsState] = useState<QueueItem[]>([]);
  const ref = useRef<QueueItem[]>([]);
  const busy = useRef(false);
  const celebrate = useRef(onCelebrate);
  celebrate.current = onCelebrate;

  const setItems = useCallback(
    (next: QueueItem[]) => {
      ref.current = next;
      setItemsState(next);
      saveQueue(memberId, next);
    },
    [memberId],
  );

  const flush = useCallback(async () => {
    if (busy.current) return;
    if (!ref.current.some((x) => !x.failed)) return;
    busy.current = true;
    let sent = false;
    let party: Celebrate | null = null;
    try {
      for (const item of [...ref.current]) {
        if (item.failed) continue;
        const r = await post({ request_id: item.id, kind: item.kind, retry: true, known: item.known, payload: item.payload });
        if (r.type === "network" || r.type === "auth") break;
        if (r.type === "rejected") {
          setItems(ref.current.map((x) => (x.id === item.id ? { ...x, failed: r.error } : x)));
          continue;
        }
        sent = true;
        setItems(ref.current.filter((x) => x.id !== item.id));
        const c = r.state.celebrate;
        if (c) party = party ? { ...c, delta: party.delta + c.delta } : c;
      }
    } finally {
      busy.current = false;
    }
    if (sent) router.refresh();
    if (party) celebrate.current(party);
  }, [router, setItems]);

  // 打開網站、網路恢復、切回這個畫面時重送；還有暫存時每 20 秒再試一次，沒有暫存就不發任何請求
  useEffect(() => {
    const saved = loadQueue(memberId);
    ref.current = saved;
    setItemsState(saved);
    void flush();
    const onVisible = () => document.visibilityState === "visible" && void flush();
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [memberId, flush]);

  const waiting = items.filter((x) => !x.failed).length;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void flush(), 20_000);
    return () => clearInterval(t);
  }, [waiting, flush]);

  const send = useCallback(
    async (kind: SubmitKind, key: string, label: string, payload: AnyPayload, known: string[]): Promise<SendResult> => {
      const id = newRequestId();
      // 刪除、改打卡紀錄、補貼不暫存（要確定有送到）；開始外送、收工會暫存，用按下去的時間
      const isDelete =
        (kind === "report" && (payload as ReportPayload).intent === "delete") ||
        (kind === "punch" && !["start", "stop"].includes((payload as PunchPayload).action)) ||
        kind === "extra";
      const r = await post({ request_id: id, kind, retry: false, payload });
      if (r.type === "ok") {
        if (ref.current.some((x) => x.key === key)) setItems(ref.current.filter((x) => x.key !== key)); // 新的已送到，舊暫存作廢
        router.refresh();
        return r;
      }
      if (r.type === "rejected" || r.type === "auth") return r;
      if (isDelete) return { type: "offline" };
      setItems(upsertQueue(ref.current, { id, kind, key, label, payload, known, savedAt: Date.now() }));
      return { type: "queued" };
    },
    [router, setItems],
  );

  const dismiss = useCallback((id: string) => setItems(ref.current.filter((x) => x.id !== id)), [setItems]);

  return { items, waiting, send, dismiss };
}
