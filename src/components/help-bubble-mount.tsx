import { getCurrentMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { featuresFor } from "@/lib/features";
import { tutorialsFor } from "@/lib/tutorials";
import { HelpBubble } from "./help-bubble";

// 每一頁右下角的 ❓ 教學影片（2026/11/22）：依身分給影片；還沒登入的人只看得到「全部」的（加入主畫面）
// 登入後手機上有 📢 公告圓鈕，❓ 並排在它左邊
// 打卡、補貼影片跟著功能開關（2026/11/29）：設定是共用暫存 60 秒，不多吃資料庫
export async function HelpBubbleMount() {
  const me = await getCurrentMember().catch(() => null);
  const features = me ? featuresFor(await getSettings().catch(() => ({})), me) : undefined;
  return <HelpBubble videos={tutorialsFor(me?.roles ?? [], features)} withAnn={!!me} introFor={me?.roles.includes("學員") ? me.id : null} />;
}
