// 收工上傳前的個資檢查（2026/11/21）：npm run privacy-check
// 用本機 data/匯入預覽.csv 的姓名、暱稱、電話，比對所有「會被上傳到 git」的檔案。
// 找到就列出檔名和數量（不印出內容），結束碼 1；都乾淨結束碼 0。
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const PREVIEW = "data/匯入預覽.csv";
if (!existsSync(PREVIEW)) {
  console.error(`找不到 ${PREVIEW}，請把名單放在 data/（不會進 git）再檢查`);
  process.exit(2);
}

const rows = readFileSync(PREVIEW, "utf8").replace(/^﻿/, "").split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(","));
const names = new Set<string>();
const phones = new Set<string>();
for (const r of rows) {
  for (const n of [r[1], ...(r[2] ?? "").split(" ")]) if (n && n.length >= 2) names.add(n);
  for (const p of [r[3], r[4]]) if (p) {
    phones.add(p);
    phones.add(p.slice(1)); // 少了開頭 0 的寫法
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 英文暱稱要整個字比對（避免 Ann 對到 annual 這種字）
const nameRes = [...names].map((n) => ({ n, re: /^[A-Za-z ]+$/.test(n) ? new RegExp(`(^|[^A-Za-z])${escape(n)}($|[^A-Za-z])`, "i") : new RegExp(escape(n)) }));

// 會被上傳的檔案：已追蹤的＋還沒追蹤但沒被 .gitignore 排除的
const files = execSync("git -c core.quotepath=false ls-files --cached --others --exclude-standard", { encoding: "utf8" }).trim().split("\n").filter(Boolean);
let bad = 0;
for (const f of files) {
  if (!existsSync(f)) continue;
  const t = readFileSync(f, "utf8");
  const n = nameRes.filter(({ re }) => re.test(t)).length;
  const p = [...phones].filter((x) => t.includes(x)).length;
  if (n || p) {
    bad++;
    console.log(`⚠ ${f}｜名單上的姓名或暱稱 ${n} 個｜名單上的電話 ${p} 個`);
  }
}
for (const must of [".env.local", "data/匯入預覽.csv", "data/匯入對照.json"]) {
  try {
    execSync(`git check-ignore -q "${must}"`);
  } catch {
    bad++;
    console.log(`⚠ ${must} 沒有被 .gitignore 排除！`);
  }
}
console.log(bad ? `\n有 ${bad} 個問題，先處理再上傳` : `✓ ${files.length} 個要上傳的檔案都沒有學員姓名或電話；.env.local、data/ 都不會上傳`);
process.exit(bad ? 1 : 0);
