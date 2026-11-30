import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./supabase-url";

// 只在伺服器端使用 secret key；所有資料表都開 RLS 且沒有 policy，瀏覽器碰不到資料庫。
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("缺少 SUPABASE_SECRET_KEY 環境變數");
  client = createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const SCREENSHOT_BUCKET = "screenshots";
