// Supabase 網址只取「https://<專案代號>.supabase.co」：從後台複製時常會帶到 /rest/v1/，
// 程式庫會自己再加一次，路徑就錯了（2026/11/20 踩到）。網站與本機腳本共用。
export function supabaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (!raw) throw new Error("缺少 NEXT_PUBLIC_SUPABASE_URL 環境變數");
  return new URL(raw.trim()).origin;
}
