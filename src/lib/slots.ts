// 回報時段（瀏覽器和伺服器共用，2026/11/23）
// 「非餐期」改名「其他時間」。預覽版和正式版共用同一個資料庫，所以改名要能分兩步：
// - 讀：舊名字一律當成「其他時間」（normalizeSlot）
// - 寫：送舊名字給 save_report（writeSlot）。資料庫改名前它照舊存；改名後 save_report 會自動轉成新名字
// 這樣資料庫改名前、改名後，新舊版程式都不會回報失敗。
export const SLOTS = ["早餐", "午餐", "晚餐", "宵夜", "其他時間"] as const;
export type Slot = (typeof SLOTS)[number];

export const LEGACY_OTHER = "非餐期";

export const SLOT_TIMES: Record<Slot, string> = { 早餐: "7–9", 午餐: "11–13", 晚餐: "17–19", 宵夜: "21–23", 其他時間: "" };

export const normalizeSlot = (s: string): string => (s === LEGACY_OTHER ? "其他時間" : s);
export const writeSlot = (s: Slot): string => (s === "其他時間" ? LEGACY_OTHER : s);
// 查資料庫裡這個時段（改名前後都找得到）
export const slotVariants = (s: Slot): string[] => (s === "其他時間" ? ["其他時間", LEGACY_OTHER] : [s]);
