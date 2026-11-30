// 訊號不好時暫存在手機上的回報、工作卡（有測試：offline-queue.test.ts；2026/11/23）
// - 只存本人剛填的內容，依帳號分開；換帳號登入不會送出別人的暫存
// - 同一天同一時段（或同一天的工作卡）只留最新的一筆
import { parseHM } from "./hours";
import { parseIncome } from "./earnings";
import { hoursSig, type AnyPayload, type HoursPayload, type PunchPayload, type ReportPayload, type SubmitKind } from "./submit-types";

export type QueueItem = {
  id: string; // 唯一編號：重送時用同一個，伺服器才不會重複記
  kind: SubmitKind;
  key: string;
  label: string;
  payload: AnyPayload;
  known: string[];
  savedAt: number;
  failed?: string; // 伺服器不收的原因（例：超過補填期限）
};

export const queueKey = (kind: SubmitKind, date: string, slot = "") => `${kind}|${date}|${slot}`;

export function sigOf(kind: SubmitKind, payload: AnyPayload): string {
  if (kind === "report") return String((payload as ReportPayload).trips);
  if (kind === "punch") return `${(payload as PunchPayload).action}|${(payload as PunchPayload).at ?? ""}`;
  if (kind === "extra") return "";
  const h = payload as HoursPayload;
  return hoursSig(parseHM(h.uber_h, h.uber_m) ?? 0, parseHM(h.job_h, h.job_m) ?? 0, parseIncome(h.income));
}

// 同一格又改一次：換成新的內容，舊內容記進 known（它可能其實已經送到伺服器了）
export function upsertQueue(list: QueueItem[], item: QueueItem): QueueItem[] {
  const old = list.find((x) => x.key === item.key);
  const known = [...new Set([...(old?.known ?? []), ...(old ? [sigOf(old.kind, old.payload)] : []), ...item.known])];
  return [...list.filter((x) => x.key !== item.key), { ...item, known }];
}

const storageKey = (memberId: string) => `dk_pending_v1:${memberId}`;

export function loadQueue(memberId: string): QueueItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey(memberId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function saveQueue(memberId: string, list: QueueItem[]) {
  try {
    if (list.length) localStorage.setItem(storageKey(memberId), JSON.stringify(list));
    else localStorage.removeItem(storageKey(memberId));
  } catch {
    // 無痕模式等存不了：畫面上的內容還在，只是關掉就沒了
  }
}

export function newRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
