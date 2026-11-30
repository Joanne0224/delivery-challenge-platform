// 回報、工作卡送出的資料格式（瀏覽器和伺服器共用，2026/11/23）
import type { NextBonus } from "./home";
import type { NewBadge } from "./badges";

// line：名次那一行；rankUp：名次有往前（慶祝卡用 🏆）；bonus：離得最近的新手獎勵
// badges：這次剛拿到的徽章（2026/11/25）
export type Celebrate = { delta: number; cheer: string; line: string | null; rankUp: boolean; bonus: NextBonus | null; date: string; badges?: NewBadge[] };
export type SubmitState = { error?: string; ok?: string; celebrate?: Celebrate; reached?: number; rate?: number | null; badges?: NewBadge[] };

export type ReportPayload = { date: string; slot: string; trips: number | null; intent: "save" | "delete" };
// extra_*：工作卡裡的補貼（2026/11/28，不必填；extra_id 是原本那筆，金額清空＝刪掉；extra_cover＝補的兩週的第一個週一）
export type HoursPayload = { date: string; uber_h: string; uber_m: string; job_h: string; job_m: string; income: string; extra_id?: number; extra_amount?: string; extra_note?: string; extra_cover?: string };
// 打卡（2026/11/27）：start、stop 會在訊號不好時暫存（at＝按下去的時間）；edit、delete 只在有網路時送
// mode（收工）：那天的外送時間是手動填的，學員選「replace 用打卡時間取代」（預設）或「add 加上去」（2026/11/28）
export type PunchPayload = { action: "start" | "stop" | "edit" | "delete"; at?: number; id?: number; start?: string; end?: string; mode?: "replace" | "add" };
// 補貼／其他收入（2026/11/27）
export type ExtraPayload = { action: "save" | "delete"; id?: number; date?: string; amount?: string; note?: string; cover?: string };
export type SubmitKind = "report" | "hours" | "punch" | "extra";
export type AnyPayload = ReportPayload | HoursPayload | PunchPayload | ExtraPayload;

// known：這支手機知道的舊值；重送時資料庫的值不在裡面＝別的裝置改過，不覆蓋
export type SubmitBody = { request_id: string; kind: SubmitKind; retry: boolean; known?: string[]; payload: AnyPayload };

export const NO_ROW = "none";
export const hoursSig = (uber: number, job: number, income: number | null | undefined) => `${uber}|${job}|${income ?? ""}`;
