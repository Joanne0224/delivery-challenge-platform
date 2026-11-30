// 右下角浮動按鈕（📢 公告、❓ 小騎士）會不會蓋到東西（純計算，有測試：fab-position.test.ts）
// 2026/11/24 使用者要求：兩顆固定在右下角不移動（小騎士在公告鈕正上方）；
// 會蓋到「＋ 回報一筆」或輸入框時先淡出、點不到，捲開就回來
export type Box = { left: number; right: number; top: number; bottom: number };

export const FAB_MARGIN = 6;

export function covers(fab: Box, boxes: Box[], margin = FAB_MARGIN): boolean {
  return boxes.some((b) => b.left - margin < fab.right && b.right + margin > fab.left && b.top - margin < fab.bottom && b.bottom + margin > fab.top);
}
