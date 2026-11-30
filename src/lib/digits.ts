// 可以直接打字的數字欄位（2026/11/25）：只留數字、去掉開頭的 0（「0888」→「888」，單獨一個「0」保留）
export function cleanDigits(v: string, maxLen: number): string {
  return v
    .normalize("NFKC")
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, maxLen);
}

// 點進數字欄位時整格選起來，直接打字就蓋掉原本的數字。
// iPhone Safari 在 focus 當下選取常被取消，所以等一下再選一次。
export function selectAllOnFocus(e: { currentTarget: HTMLInputElement }) {
  const el = e.currentTarget;
  const pick = () => {
    try {
      el.setSelectionRange(0, el.value.length);
    } catch {
      el.select();
    }
  };
  pick();
  setTimeout(pick, 0);
}
