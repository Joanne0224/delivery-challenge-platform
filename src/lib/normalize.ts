// 手機統一成 09xxxxxxxx；886919xxxxxx、+886 919-xxx-xxx、少了開頭 0 的 9 碼都會轉成同一個格式。
export function normalizePhone(input: string): string {
  let digits = input.normalize("NFKC").replace(/\D/g, "");
  if (digits.startsWith("886")) digits = "0" + digits.slice(3);
  if (digits.length === 9 && digits.startsWith("9")) digits = "0" + digits;
  return digits;
}

export function isValidPhone(phone: string): boolean {
  return /^09\d{8}$/.test(phone);
}

// 常見異體字：學員輸入和名單用字不同時仍能比對成功
const VARIANTS: Record<string, string> = {
  温: "溫", 悦: "悅", 黄: "黃", 吴: "吳", 峯: "峰", 羣: "群", 裏: "裡", 綫: "線", 鷄: "雞", 姗: "姍",
  姸: "妍", 爲: "為", 臺: "台", 説: "說", 鋭: "銳", 徳: "德", 眞: "真", 静: "靜", 淸: "清",
};

const HAN = /\p{Script=Han}/u;

// 比對用姓名：全形轉半形、去空白、異體字統一；有中文時去掉英文名
// （「林大同 David LIN」→「林大同」）；全英文的（例：Amy）轉小寫。
export function nameKey(input: string): string {
  let s = input.normalize("NFKC").replace(/\s+/g, "");
  if (HAN.test(s)) s = s.replace(/[A-Za-z.\-'_]/g, "");
  else s = s.toLowerCase();
  return Array.from(s, (ch) => VARIANTS[ch] ?? ch).join("");
}

// 顯示用姓名：有中文時只留中文（去英文名與多餘空白）
export function displayName(input: string): string {
  const s = input.normalize("NFKC").trim();
  if (!HAN.test(s)) return s.replace(/\s+/g, " ");
  return s.replace(/[A-Za-z.\-'_]/g, "").replace(/\s+/g, "");
}
