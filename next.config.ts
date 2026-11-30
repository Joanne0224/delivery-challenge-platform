import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // 新手獎勵頁截圖：手機端先壓到 1 MB 內再送；Vercel 單次請求上限 4.5 MB
    serverActions: { bodySizeLimit: "4mb" },
    // 30 秒內回到同一頁，直接用手機上已有的畫面，不回伺服器重算（2026/11/21 省 Vercel 用量）
    // 送出回報、改設定等動作會清掉，所以自己的資料不會看到舊的
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
