import type { MetadataRoute } from "next";

// 加入主畫面像 App（2026/11/23）：只有這份說明和圖示，沒有 service worker，不會把回報資料快取在手機上
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "外送王",
    short_name: "外送王",
    description: "外送陪跑團 外送王比賽",
    lang: "zh-Hant",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#EE6A2A",
    background_color: "#F3EEE4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
