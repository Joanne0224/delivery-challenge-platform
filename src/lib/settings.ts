import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./supabase";
import type { TimeRules } from "./uber-time";

export type Settings = TimeRules & {
  finalist_count: number;
  prize_split: number[];
  novice_days: number;
  novice_target: number;
  session_expires_at: string;
  reporting_open: boolean;
  self_register_open: boolean; // 登入頁「新建一筆」自行註冊，預設關閉
  test_mode: boolean; // 測試模式（見 test-mode.ts）
  test_started_at: string | null;
  test_auto_end_at: string;
  daily_hours_target: number; // 每天工時目標（小時），預設 8
  weekly_hours_target: number; // 每週工時目標（小時），預設 40
  alert_limits?: unknown; // 異常數字門檻（見 lib/anomaly.ts normalizeLimits）
  punch_enabled?: boolean; // 🛵 打卡計工時開關（2026/11/28，預設關；見 lib/features.ts）
  extra_enabled?: boolean; // 💰 補貼開關（2026/11/28，預設關）
  king_badge_thresholds?: unknown; // 外送王累計徽章門檻 6 個（見 lib/badges.ts kingThresholds；沒設用預設 50～1000）
};

export const SETTINGS_TAG = "settings";

// 全站共用設定暫存 60 秒；改設定時用 revalidateTag(SETTINGS_TAG) 立刻清掉（借鏡 #11、坑 #7）
// 用 select("*")：之後新加的設定欄位還沒建好時，網站照樣能開（缺的用預設值）
export const getSettings = unstable_cache(
  async (): Promise<Settings> => {
    const { data, error } = await db().from("settings").select("*").single();
    if (error) throw error;
    return {
      self_register_open: false,
      punch_enabled: false,
      extra_enabled: false,
      test_mode: false,
      test_started_at: null,
      test_auto_end_at: "2026-11-24T00:00:00+08:00",
      daily_hours_target: 8,
      weekly_hours_target: 40,
      week_lock_hour: 12, // 上一週補填、修改到週一中午 12:00（2026/11/22）
      ...data,
    } as Settings;
  },
  ["settings"],
  { revalidate: 60, tags: [SETTINGS_TAG] },
);
