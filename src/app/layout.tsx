import type { Metadata, Viewport } from "next";
import { Fredoka } from "next/font/google";
import "./globals.css";
import { LineBrowserHint } from "@/components/line-browser-hint";
import { TestBanner } from "@/components/test-banner";
import { ViewAsMount } from "@/components/view-as-mount";
import { AnnouncementsMount } from "@/components/announcements-mount";
import { HelpBubbleMount } from "@/components/help-bubble-mount";

// 數字用圓潤的遊戲字體（只含英數，中文照用系統字）
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka" });

export const metadata: Metadata = {
  title: "外送王",
  description: "外送陪跑團 外送王比賽",
  applicationName: "外送王",
  appleWebApp: { capable: true, title: "外送王", statusBarStyle: "default" },
  // 分頁小圖示（2026/11/25 修）：metadata 寫了 icons 就不會自動帶 app/icon.svg，所以 icon 也要寫在這裡，不然 Chrome 顯示地球
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/icons/icon-192.png",
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#EE6A2A",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant" className={fredoka.variable}>
      <body className="antialiased">
        {/* 測試中、預覽中的提示條疊在一起黏在最上面，捲動時不互相蓋住 */}
        <div className="sticky top-0 z-40">
          <TestBanner />
          <ViewAsMount />
        </div>
        {/* 內容框：寬螢幕是看得見的框（圓角、陰影），公告書籤黏在它右邊；手機上就是整個螢幕（見 globals.css .app-frame；寬度 --frame-w，電腦約 1400px） */}
        <main className="app-frame mx-auto min-h-screen pb-[calc(12rem+env(safe-area-inset-bottom))]">
          <LineBrowserHint />
          {children}
        </main>
        <AnnouncementsMount />
        <HelpBubbleMount />
      </body>
    </html>
  );
}
