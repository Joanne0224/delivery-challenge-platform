import "server-only";
// 私有圖片的固定簽名網址（2026/11/21）
import { unstable_cache } from "next/cache";
import { db } from "@/lib/supabase";

// 私有照片的簽名網址「固定一段時間」（2026/11/19，Supabase 流量超標）
//
// 原本每次打開頁面都重新簽一次網址，網址每次都不同，手機就當成新圖片重抓：
// 11/18 一天還款截圖 107 張被下載 4,668 次、圖片共約 1 GB，免費額度一個月才 5.5 GB。
// 改成：同一張圖在同一個 4 小時時段內都拿到同一個網址（存在 Next 的共用暫存），
// 瀏覽器看過一次就沿用，不再跟 Supabase 重抓。
//
// - 時段編號放進暫存的 key：時段一換就簽新網址，不會拿到過期的舊網址
// - 網址有效 8 小時：就算在時段最後一刻打開頁面，也還有 4 小時以上可以看
// - 同一輪要簽的路徑合併成一次 createSignedUrls（不會一張圖打一次 API）
// - Supabase 回圖時 Expires＝網址到期時間，所以瀏覽器在到期前完全不會重抓；
//   網址固定後重複的請求也會命中 Supabase CDN（算「快取流量」，跟一般流量是各自 5 GB 的額度）
// - 開發模式下用「強制重新整理」（Cache-Control: no-cache）會跳過暫存、每次重簽，正式站不受影響
const WINDOW_MS = 4 * 3600 * 1000;
const EXPIRES_SECONDS = 8 * 3600;

type Batch = { paths: Set<string>; result: Promise<Map<string, string>> };
const queues = new Map<string, Batch>();

function signLater(bucket: string, path: string): Promise<string | undefined> {
  let b = queues.get(bucket);
  if (!b) {
    const paths = new Set<string>();
    const result = new Promise((r) => setTimeout(r, 0)).then(async () => {
      queues.delete(bucket);
      const { data, error } = await db().storage.from(bucket).createSignedUrls([...paths], EXPIRES_SECONDS);
      if (error) throw error;
      return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl && !d.error ? [[d.path, d.signedUrl] as const] : [])));
    });
    b = { paths, result };
    queues.set(bucket, b);
  }
  b.paths.add(path);
  return b.result.then((m) => m.get(path));
}

const cachedSign = unstable_cache(
  async (bucket: string, path: string, window: number) => {
    void window; // 只用來當暫存 key 的一部分（時段一換就重簽）
    const url = await signLater(bucket, path);
    // 簽不到（檔案不見了）就丟錯，不要把「沒有網址」存進暫存
    if (!url) throw new Error("sign failed");
    return url;
  },
  ["stable-signed-url-v1"],
  { revalidate: EXPIRES_SECONDS },
);

// path → 簽名網址；簽不到的路徑不放進結果（畫面照舊略過）
export async function signStable(bucket: string, paths: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(paths.filter(Boolean))];
  if (uniq.length === 0) return new Map();
  const window = Math.floor(Date.now() / WINDOW_MS);
  const pairs = await Promise.all(
    uniq.map((p) =>
      cachedSign(bucket, p, window).then(
        (url) => [p, url] as const,
        () => null,
      ),
    ),
  );
  return new Map(pairs.filter((x): x is readonly [string, string] => !!x));
}
