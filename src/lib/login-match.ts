import { HELP_TEXT } from "./texts";
import { nameKey } from "./normalize";

// 登入比對（純計算，有測試：login-match.test.ts）。規格書「登入流程」：
// 1. 手機找得到、姓名也對 → 確認後登入
// 2. 手機找不到，姓名對到一位「還沒留電話」的人 → 確認後把這支手機寫進他的資料並登入
// 3. 姓名對到的人已經有另一支手機 → 不讓登入
// 4. 都找不到 → 不讓登入
// 另外（2026/11/20 使用者同意）：手機找得到但姓名對不上 → 不讓登入，
// 避免拿別人的手機亂試；畫面請他「在群組留言並 @管理員」。

export type LoginCandidate = {
  id: string;
  name_key: string;
  aliases: string[];
  phone: string | null;
  phone_alt: string | null;
  left_at: string | null;
};

export type LoginMatch<T> =
  | { kind: "phone"; member: T; viaAlt: boolean } // 用名單上的手機登入
  | { kind: "fill"; member: T } // 首次補填電話
  | { kind: "error"; message: string };

export function matchLogin<T extends LoginCandidate>(members: T[], phone: string, name: string): LoginMatch<T> {
  const key = nameKey(name);
  const nameMatches = (m: T) => m.name_key === key || m.aliases.includes(key);

  const byPhone = members.filter((m) => m.phone === phone || m.phone_alt === phone);
  if (byPhone.length) {
    const m = byPhone.find(nameMatches);
    if (!m) return { kind: "error", message: `這支手機和姓名對不上，${HELP_TEXT}。` };
    if (m.left_at) return { kind: "error", message: `你已退出比賽。有問題${HELP_TEXT}。` };
    return { kind: "phone", member: m, viaAlt: m.phone !== phone };
  }

  const byName = members.filter(nameMatches);
  if (byName.length === 1) {
    const m = byName[0];
    if (m.left_at) return { kind: "error", message: `你已退出比賽。有問題${HELP_TEXT}。` };
    if (m.phone || m.phone_alt) {
      return { kind: "error", message: `這個名字已經綁定另一支手機，不能用這支登入。${HELP_TEXT}。` };
    }
    return { kind: "fill", member: m };
  }
  return { kind: "error", message: `找不到你的報名資料，${HELP_TEXT}。` };
}
