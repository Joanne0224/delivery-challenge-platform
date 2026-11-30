// 假資料：npm run seed（會先清掉之前建的假資料再重建；npm run seed -- --clean 只清除）
//
// - 姓名、手機、趟數、收入全部是程式產生的，跟任何真人無關
// - 手機一律 0990 開頭；資料庫裡只要有別的手機，或有人沒有手機，就當成正式資料庫，直接停下來不寫
// - 比賽日期會改成以「今天」為準（第 3 週進行中），什麼時候跑都看得到完整畫面
// - 亂數固定種子，每次產生的數字都一樣
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "../src/lib/supabase-url.ts";
import { nameKey } from "../src/lib/normalize.ts";

const PREFIX = "0990";
const db = createClient(supabaseUrl(), process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const existing = check(await db.from("members").select("id, phone"))!;
if (existing.some((m) => !m.phone?.startsWith(PREFIX))) {
  console.error("資料庫裡有不是假資料的學員，為了安全不寫入。請用全新的資料庫。");
  process.exit(1);
}
if (existing.length) {
  const ids = existing.map((m) => m.id);
  for (const t of ["report_history", "announcements"] as const) {
    check(await db.from(t).delete().in(t === "announcements" ? "created_by" : "member_id", ids).select("id"));
  }
  check(await db.from("members").delete().in("id", ids).select("id"));
}
if (process.argv.includes("--clean")) {
  console.log(`已清除 ${existing.length} 位假學員。`);
  process.exit(0);
}

// ── 固定種子亂數 ──
let state = 20261124;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));

// ── 日期（台灣時間，04:00 換日）──
const DAY = 86_400_000;
const todayMs = Date.parse(new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const weekday = (new Date(todayMs).getUTCDay() + 6) % 7; // 週一＝0
const start = todayMs - weekday * DAY - 13 * DAY; // 兩週前的週二開跑
const at = (ms: number, hhmm: string) => `${iso(ms)}T${hhmm}:00+08:00`;
check(
  await db.from("settings").update({
    comp_start: iso(start),
    comp_end: iso(start + 52 * DAY),
    freeze_at: at(start + 46 * DAY, "00:00"),
    final_deadline: at(start + 53 * DAY, "12:00"),
    session_expires_at: at(start + 96 * DAY, "23:59"),
    test_mode: false,
    self_register_open: false,
    punch_enabled: true,
    extra_enabled: true,
  }).eq("id", true).select("id"),
);

// ── 名單：八組、每組五人，另有大隊長和管理員 ──
const FAMILY = [..."林陳張吳許蔡葉江范石溫杜"];
const GIVEN = ["小風", "小雨", "小晨", "阿光", "小禾", "阿樂", "小湛", "阿澄", "小橙", "阿岳"];
const names = Array.from({ length: 40 }, (_, i) => FAMILY[i % FAMILY.length] + GIVEN[(i * 3 + Math.floor(i / FAMILY.length)) % GIVEN.length]);
type Seed = { name: string; phone: string; group_no: number | null; roles: string[]; competes: boolean };
const people: Seed[] = names.map((name, i) => ({
  name,
  phone: `${PREFIX}${String(100001 + i)}`,
  group_no: (i % 8) + 1,
  roles: i < 8 ? ["學員", "外送關懷長"] : ["學員"],
  competes: true,
}));
people.push({ name: "展示大隊長", phone: `${PREFIX}200001`, group_no: null, roles: ["大隊長"], competes: false });
people.push({ name: "展示管理員", phone: `${PREFIX}300001`, group_no: null, roles: ["管理員"], competes: false });

const bound = new Date(start - 2 * DAY).toISOString();
const members = check(
  await db.from("members").insert(people.map((p) => ({ ...p, name_key: nameKey(p.name), phone_bound_at: bound }))).select("id, name, group_no, roles"),
)!;
const byName = new Map(members.map((m) => [m.name, m]));
const students = names.map((n) => byName.get(n)!);
for (let g = 1; g <= 8; g++) check(await db.from("groups").update({ care_leader_id: students[g - 1].id }).eq("no", g).select("no"));

// 每三位有一位是新手；第 11 位（DEMO）的數字固定漂亮一點，適合截圖
const DEMO = 10;
const isNovice = (i: number) => i % 3 === 1;
check(
  await db.from("onboarding").insert(
    students.map((m, i) =>
      isNovice(i)
        ? { member_id: m.id, prior_uber: false, registered_on: iso(start - 2 * DAY), start_trips: 5 + (i % 4) * 3, start_as_of: iso(start - DAY) }
        : { member_id: m.id, prior_uber: true, start_as_of: iso(start - DAY) },
    ),
  ).select("member_id"),
);

// ── 每日回報、工時、收入 ──
const SLOT_POOL = ["早餐", "午餐", "晚餐", "宵夜"] as const;
const reports: Record<string, unknown>[] = [];
const history: Record<string, unknown>[] = [];
const hours: Record<string, unknown>[] = [];
const last = new Map<string, string>();
const totalDays = Math.round((todayMs - start) / DAY);
students.forEach((m, i) => {
  const energy = i === DEMO ? 0.95 : 0.35 + rand() * 0.6;
  for (let d = 0; d <= totalDays; d++) {
    const ms = start + d * DAY;
    const isToday = d === totalDays;
    if (i === 38 || i === 39) continue; // 兩位還沒開始，看得到「還沒回報」的畫面
    if (i !== DEMO && rand() > energy) continue;
    let trips = 0;
    const slots = isToday ? ["午餐"] : SLOT_POOL.filter((s) => (s === "午餐" || s === "晚餐" ? rand() < 0.85 : rand() < 0.25));
    for (const slot of slots) {
      const n = i === DEMO ? int(3, 7) : int(2, Math.round(3 + energy * 4));
      trips += n;
      // 今天的回報用「現在往前幾分鐘」，其他天用當天晚上
      const when = isToday ? new Date(Date.now() - (i + 1) * 61_000).toISOString() : at(ms, `2${int(1, 3)}:${String(int(10, 59))}`);
      reports.push({ member_id: m.id, report_date: iso(ms), slot, trips: n, updated_by: m.id, created_at: when, updated_at: when });
      history.push({ member_id: m.id, report_date: iso(ms), slot, action: "新增", new_trips: n, actor_id: m.id, changed_at: when });
      const w = new Date(when).toISOString();
      if (!last.get(m.id) || last.get(m.id)! < w) last.set(m.id, w);
    }
    if (!trips) continue;
    const minutes = trips * int(22, 30);
    const forgot = i !== DEMO && rand() < 0.06; // 少數人忘了填收入，看得到「收入未填」
    hours.push({ member_id: m.id, work_date: iso(ms), uber_minutes: minutes, job_minutes: d % 7 < 5 && i % 2 ? 240 : 0, income: forgot ? null : trips * int(72, 96) });
  }
});
check(await db.from("reports").insert(reports).select("id"));
check(await db.from("report_history").insert(history).select("id"));
check(await db.from("work_hours").insert(hours).select("member_id"));
for (const [id, t] of last) check(await db.from("members").update({ last_report_at: t }).eq("id", id).select("id"));

// 保障補貼：補前兩週，系統依兩週的外送時間比例分配
const thisMonday = todayMs - weekday * DAY;
check(
  await db.from("extra_income").insert([DEMO, 2, 5].map((i) => ({ member_id: students[i].id, income_date: iso(todayMs), amount: 1200 + i * 60, cover_from: iso(thisMonday - 14 * DAY) }))).select("id"),
);

const admin = byName.get("展示管理員")!;
check(
  await db.from("announcements").insert({
    title: "每週一中午 12:00 前補完上週回報",
    body: "上一週的趟數、工時和收入，可以補填到週一中午 12:00，之後就會鎖住。",
    important: true,
    created_by: admin.id,
    created_by_name: "展示管理員",
  }).select("id"),
);

console.log(`已建立 ${members.length} 位假人員、${reports.length} 筆回報、${hours.length} 筆工作卡。登入用：`);
for (const [role, p] of [
  ["學員", people[DEMO]],
  ["外送關懷長", people[2]],
  ["大隊長", people[40]],
  ["管理員", people[41]],
] as const) console.log(`  ${role}　手機 ${p.phone}　姓名 ${p.name}`);
