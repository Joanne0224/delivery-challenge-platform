import { getActiveSettings } from "@/lib/test-mode";
import { TEST_BANNER } from "@/lib/texts";
import { getCurrentMember } from "@/lib/session";

// 測試模式中，每一頁最上面都顯示（讓參與測試的夥伴知道資料會清除）
// 示範帳號不顯示：錄教學影片時畫面才乾淨（2026/11/23 使用者要求）
export async function TestBanner() {
  const [s, me] = await Promise.all([getActiveSettings().catch(() => null), getCurrentMember().catch(() => null)]);
  if (!s?.test_mode || me?.is_test) return null;
  return (
    <div role="status" className="bg-gold px-4 py-2.5 text-center text-sm font-black tracking-wide text-ink shadow-md">
      {TEST_BANNER}
    </div>
  );
}
