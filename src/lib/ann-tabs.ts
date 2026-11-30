// 公告分頁（2026/11/29 使用者要求）——分類規則都在這裡，畫面只負責顯示
//
// 學員的公告視窗：
//   ✨ 最新消息＝還沒按【我看過了】的＋3 天內發布的（這次打開才按看過的，先留在最新消息，下次打開才移走）
//     排序：「重要」而且還沒看的固定在最上面，其餘新的在前（置頂不再排最上面）
//   📂 消息歷史＝看過、而且超過 3 天的，新的在前；只顯示標題和日期，點了才展開
//   已下架的公告伺服器本來就不送，兩邊都不會出現
// 管理頁：已發布／預約發布／已下架三個分頁；已發布 7 天內的完整顯示，更早的收成一行

export const RECENT_DAYS = 3;
export const ADMIN_RECENT_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

type StudentAnn = { id: string; read: boolean; important: boolean; publishedAt: string };

const newestFirst = (a: { publishedAt: string }, b: { publishedAt: string }) => b.publishedAt.localeCompare(a.publishedAt);

export function splitStudentAnns<T extends StudentAnn>(items: T[], now: number, readThisTime: ReadonlySet<string> = new Set()): { latest: T[]; history: T[] } {
  const cutoff = now - RECENT_DAYS * DAY;
  const isLatest = (a: T) => !a.read || readThisTime.has(a.id) || Date.parse(a.publishedAt) >= cutoff;
  const latest = items.filter(isLatest);
  const top = latest.filter((a) => a.important && !a.read).sort(newestFirst);
  const rest = latest.filter((a) => !(a.important && !a.read)).sort(newestFirst);
  return { latest: [...top, ...rest], history: items.filter((a) => !isLatest(a)).sort(newestFirst) };
}

export type AdminTab = "published" | "scheduled" | "removed";

// 已發布的公告：7 天內的完整顯示；更早的收成一行
export const isAdminRecent = (publishAt: string, now: number) => Date.parse(publishAt) >= now - ADMIN_RECENT_DAYS * DAY;
