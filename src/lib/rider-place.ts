// ❓ 問號小騎士的騎行（純計算，有測試：rider-place.test.ts）
// 2026/11/24 使用者要求：小騎士固定停在公告鈕正上方；每次打開頁面 5 秒後慢慢騎一趟（往左再回來），之後停著不動
// 騎的時候碰到「＋ 回報一筆」、輸入框就停在前面
export type Box = { left: number; right: number; top: number; bottom: number };

export const RIDER_SIZE = 52;
const EDGE = 16; // 離畫面左邊
const MARGIN = 8;
export const RIDE_MIN = 120; // 能騎的距離太短就不騎
export const RIDE_SPEED = 19; // 一秒幾 px（原本 38，使用者要再慢一半）
export const RIDE_HOLD = 1200; // 騎到最左邊停一下

// 從現在位置往左能騎多遠（同一條水平帶上有回報按鈕、輸入框就停在它右邊）
export function rideDistance(hard: Box[], me: Box): number {
  let limit = EDGE;
  for (const b of hard) {
    const inBand = b.top - MARGIN < me.bottom && b.bottom + MARGIN > me.top;
    if (inBand && b.left < me.left) limit = Math.max(limit, b.right + MARGIN);
  }
  const d = me.left - limit;
  return d >= RIDE_MIN ? Math.round(d) : 0;
}

// 單趟多久（毫秒）：去＋停＋回
export const rideDuration = (d: number) => Math.round((d / RIDE_SPEED) * 1000 * 2 + RIDE_HOLD);

export const canRide = (s: { reduced: boolean; pageHidden: boolean; typing: boolean; scrolling: boolean; modal: boolean }) => !s.reduced && !s.pageHidden && !s.typing && !s.scrolling && !s.modal;
