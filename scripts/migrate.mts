// 執行資料庫 migration（2026/11/21 起由開發者自己跑，不再請使用者貼 SQL Editor）
//
//   npm run migrate                      → 依檔名順序執行 supabase/migrations 裡還沒跑過的檔案
//   npm run migrate -- --status          → 只列出哪些跑過、哪些還沒
//   npm run migrate -- --mark <檔名>     → 標記為已執行（之前用 SQL Editor 手動跑過的）
//
// 連線用 .env.local 的 SUPABASE_DB_URL。每個檔案在一個交易裡執行：中途出錯整個退回，不會跑一半。
// 跑過的記在 public.schema_migrations（開 RLS、不設 policy，瀏覽器讀不到）。
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const DIR = "supabase/migrations";
const url = process.env.SUPABASE_DB_URL;
if (!url) throw new Error("缺少 .env.local 的 SUPABASE_DB_URL");

// 本機資料庫沒有加密連線
const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
await client.connect();
await client.query(`
  create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now());
  alter table public.schema_migrations enable row level security;
  revoke all on public.schema_migrations from anon, authenticated;
`);

const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
const { rows } = await client.query<{ name: string }>("select name from public.schema_migrations");
const done = new Set(rows.map((r) => r.name));
const args = process.argv.slice(2);

try {
  if (args[0] === "--status") {
    for (const f of files) console.log(`${done.has(f) ? "✓ 已執行" : "・未執行"}  ${f}`);
  } else if (args[0] === "--mark") {
    for (const f of args.slice(1)) {
      if (!files.includes(f)) throw new Error(`找不到 ${f}`);
      await client.query("insert into public.schema_migrations (name) values ($1) on conflict do nothing", [f]);
      console.log(`已標記為執行過：${f}`);
    }
  } else {
    const pending = files.filter((f) => !done.has(f));
    if (!pending.length) console.log("沒有要執行的 migration");
    for (const f of pending) {
      const sql = readFileSync(`${DIR}/${f}`, "utf8");
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into public.schema_migrations (name) values ($1)", [f]);
        await client.query("commit");
        console.log(`✓ ${f}`);
      } catch (e) {
        await client.query("rollback");
        console.error(`✗ ${f}：${(e as Error).message}（已整個退回，沒有改到資料庫）`);
        process.exitCode = 1;
        break;
      }
    }
  }
} finally {
  await client.end();
}
