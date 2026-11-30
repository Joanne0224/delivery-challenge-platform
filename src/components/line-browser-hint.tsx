"use client";

import { useEffect, useState } from "react";

// 備案：舊版 LINE 沒有自動跳到外部瀏覽器時，畫面上方提示手動換（middleware.ts 會先試自動跳轉）
export function LineBrowserHint() {
  const [inLine, setInLine] = useState(false);
  useEffect(() => {
    setInLine(/ Line\//i.test(navigator.userAgent));
  }, []);
  if (!inLine) return null;
  return (
    <div className="mb-4 rounded-xl bg-cream px-4 py-3 text-sm text-ink ring-1 ring-gold">
      <p className="font-semibold">建議改用 Safari 或 Chrome 開啟</p>
      <p className="mt-1">在 LINE 裡登入的狀態，換到其他地方就要重新登入。請點右上角「⋯」或「⋮」，選「用預設瀏覽器開啟」。</p>
    </div>
  );
}
