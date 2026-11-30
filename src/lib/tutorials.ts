// 教學影片清單（2026/11/22；2026/11/23 換成第 0 支整體介紹＋四支小影片；11/29 換新版今天工作卡、加打卡計工時、保障補貼）——以後加影片、換影片只改這個檔。
//
// 每支影片：
//   no        編號（畫面上顯示 ⓪①②）
//   title     標題；sub 一句話說明；duration 片長（例 "1:20"）
//   who       誰看得到："全部"（含還沒登入的人）、"登入"（登入的人都看得到）、"學員"，或身分名稱（外送關懷長、大隊長、管理員）；可以給好幾個
//   pages     這支是哪幾頁的教學（點 ❓ 時，清單最上面先列「這一頁的教學」）；"*"＝每一頁
//   spot      頁面上哪一塊要亮框（頁面那一塊標 data-help-video="這個 spot"，點亮框就播）
//   youtube   YouTube 影片 ID（網址 youtube.com/shorts/ 或 youtu.be/ 後面那串）；嵌入一律用 youtube.com/embed/ID
//
// 公開版：影片 ID 換成佔位字 DEMO_VIDEO，換成自己的 YouTube ID 就能播。
// 規則（2026/11/22 使用者定）：還沒填 youtube 的影片整支藏起來；一頁連一支可以播的都沒有，那一頁就不出現 ❓。
// 所以錄好一支、把 ID 填進來，對應的頁面就會長出 ❓。
// 錄影一律用手機畫面；YouTube 要開「允許嵌入」，不然 ❓ 裡會顯示無法播放。

import type { Features } from "./features";

export type Who = "全部" | "登入" | "學員" | "外送關懷長" | "大隊長" | "管理員";

export type Tutorial = {
  id: string;
  no: number;
  icon: string;
  title: string;
  sub: string;
  duration: string;
  who: Who[];
  pages: string[];
  spot?: string;
  youtube?: string;
  feature?: keyof Features; // 跟著管理頁功能開關：關著時不顯示
};

export const INTRO_ID = "intro";

export const TUTORIALS: Tutorial[] = [
  {
    id: INTRO_ID,
    no: 0,
    icon: "🎬",
    title: "整體介紹",
    sub: "登入＋加入主畫面、回報一筆、填今天工作卡",
    duration: "1:23",
    who: ["全部"],
    pages: ["*"],
    youtube: "DEMO_VIDEO",
  },
  {
    id: "report",
    no: 1,
    icon: "📝",
    title: "回報一筆",
    sub: "選時段 → 填趟數 → 送出；填錯怎麼改",
    duration: "0:37",
    who: ["學員", "外送關懷長", "大隊長"],
    pages: ["/me"],
    spot: "report",
    youtube: "DEMO_VIDEO",
  },
  {
    id: "hours",
    no: 2,
    icon: "⏱️",
    title: "今天工作卡",
    sub: "填外送時間（打卡自動加）、外送收入，系統幫你算時薪",
    duration: "0:45",
    who: ["學員", "外送關懷長", "大隊長"],
    pages: ["/me"],
    spot: "hours",
    youtube: "DEMO_VIDEO",
  },
  // 打卡、補貼兩支跟著管理頁功能開關：關著時不顯示（示範帳號一律顯示），見 tutorialsFor 的 features
  {
    id: "punch",
    no: 3,
    icon: "🛵",
    title: "打卡計工時",
    sub: "按「開始外送」「收工」自動記外送時間；記錯怎麼改、怎麼刪",
    duration: "1:10",
    who: ["學員", "外送關懷長", "大隊長"],
    pages: ["/me"],
    spot: "punch",
    youtube: "DEMO_VIDEO",
    feature: "punch",
  },
  {
    id: "extra",
    no: 4,
    icon: "💵",
    title: "保障補貼",
    sub: "補貼入帳那天填在工作卡，選補哪兩週，時薪自動含補貼",
    duration: "0:56",
    who: ["學員", "外送關懷長", "大隊長"],
    pages: ["/me"],
    spot: "extra",
    youtube: "DEMO_VIDEO",
    feature: "extra",
  },
  {
    id: "announcements",
    no: 5,
    icon: "📢",
    title: "公告怎麼看",
    sub: "紅點、置頂，看完按【我看過了】",
    duration: "0:30",
    who: ["登入"],
    pages: ["/me"],
    spot: "announcements",
    youtube: "DEMO_VIDEO",
  },
  {
    id: "team",
    no: 6,
    icon: "👥",
    title: "關懷長看組員頁",
    sub: "誰今天還沒回報、收入未填、工時和新手 80 趟",
    duration: "0:32",
    who: ["外送關懷長", "大隊長", "管理員"],
    pages: ["/team"],
    youtube: "DEMO_VIDEO",
  },
  // 下面這幾支還沒有影片，先藏起來
  {
    id: "setup-novice",
    no: 7,
    icon: "⚙️",
    title: "我的設定和新手 80 趟",
    sub: "之前註冊過／新手／還沒註冊；看新手騎行路線",
    duration: "",
    who: ["學員"],
    pages: ["/me", "/setup"],
    spot: "setup",
    youtube: "",
  },
  {
    id: "leaderboard",
    no: 8,
    icon: "🏆",
    title: "排行榜怎麼看",
    sub: "我的名次、入圍線、各組排名",
    duration: "",
    who: ["登入"],
    pages: ["/leaderboard"],
    youtube: "",
  },
  {
    id: "finalist-upload",
    no: 9,
    icon: "📸",
    title: "入圍者截圖上傳",
    sub: "之後再錄（第二版上傳頁做好後）",
    duration: "",
    who: ["學員"],
    pages: [],
    youtube: "",
  },
];

// 這個人看得到、而且已經可以播的影片（roles 空的＝還沒登入，只看得到「全部」）
// features：打卡、補貼開關（featuresFor 已經算好示範帳號一律開）；沒給＝都關
// 編號照看得到的順序重新排（⓪①②…），開關關著或看不到的影片不會留空號
export function tutorialsFor(roles: readonly string[], features: Features = { punch: false, extra: false }): Tutorial[] {
  const loggedIn = roles.length > 0;
  return TUTORIALS.filter(
    (t) => !!t.youtube && (!t.feature || features[t.feature]) && t.who.some((w) => w === "全部" || (w === "登入" && loggedIn) || roles.includes(w)),
  ).map((t, i) => ({ ...t, no: i }));
}

// 嵌入網址：Shorts 也用 embed，不用 shorts 網址
export const embedUrl = (youtube: string) => `https://www.youtube.com/embed/${youtube}?autoplay=1&playsinline=1&rel=0`;

export const CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
