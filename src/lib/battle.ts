// 📣 今日戰報（2026/11/25 使用者定，純計算＋文字，瀏覽器和伺服器共用，有測試）
// - 全體今天趟數、今天回報人數／總人數（回報＝今天有回報趟數或填了工作卡，跟組員頁一致）
// - 各組今天趟數排名（附人數）
// - 今日之星：今天趟數前 3 名，同分的照先回報的排（今天最後一次新增／修改回報的時間早的在前）
// - 今天新拿到的徽章（外送王累計、新手里程碑）
// - 1/9 蓋牌起：只留「今天回報人數」（看即時名次的人除外）
// 示範帳號、退出的人不算（讀資料時就排除）
import { dateParts } from "./uber-time";

export type BattlePerson = { id: string; name: string; group_no: number | null; competes: boolean; trips: number; lastAt: string | null; reported: boolean };
export type BattleGroup = { no: number; name: string };
export type BattleBadge = { name: string; title: string };

export type Battle = {
  date: string;
  asOf: string; // 「21:30」
  frozen: boolean; // 蓋牌中：只留回報人數
  reported: number;
  members: number;
  total: number | null;
  groups: { no: number; name: string; trips: number; members: number }[] | null;
  stars: { name: string; group: string; trips: number }[] | null;
  badges: BattleBadge[] | null;
};

export function buildBattle(i: { date: string; asOf: string; frozen: boolean; people: BattlePerson[]; groups: BattleGroup[]; badges: BattleBadge[] }): Battle {
  const reported = i.people.filter((p) => p.reported).length;
  if (i.frozen) return { date: i.date, asOf: i.asOf, frozen: true, reported, members: i.people.length, total: null, groups: null, stars: null, badges: null };
  const groupName = (no: number | null) => i.groups.find((g) => g.no === no)?.name ?? "待分組";
  const groups = i.groups
    .map((g) => {
      const inG = i.people.filter((p) => p.group_no === g.no);
      return { no: g.no, name: g.name, trips: inG.reduce((s, p) => s + p.trips, 0), members: inG.length };
    })
    .sort((a, b) => b.trips - a.trips || a.no - b.no);
  const at = (p: BattlePerson) => (p.lastAt ? Date.parse(p.lastAt) : Infinity);
  const stars = i.people
    .filter((p) => p.competes && p.trips > 0)
    .sort((a, b) => b.trips - a.trips || at(a) - at(b))
    .slice(0, 3)
    .map((p) => ({ name: p.name, group: groupName(p.group_no), trips: p.trips }));
  return {
    date: i.date,
    asOf: i.asOf,
    frozen: false,
    reported,
    members: i.people.length,
    total: i.people.reduce((s, p) => s + p.trips, 0),
    groups,
    stars,
    badges: i.badges,
  };
}

const MEDAL = ["🥇", "🥈", "🥉"];

// 貼到 LINE 的文字
export function battleText(b: Battle): string {
  const { md, wd } = dateParts(b.date);
  const head = `📣 今日戰報｜${md}${wd} 截至 ${b.asOf}`;
  if (b.frozen) return [head, `✅ 今天回報 ${b.reported}／${b.members} 人`, "🙈 蓋牌中，名次和趟數結業典禮見分曉！", "每天一趟，越跑越近 🛵"].join("\n");
  const lines = [head, `🛵 全體 ${b.total} 趟・回報 ${b.reported}／${b.members} 人`];
  if (b.groups?.length) {
    lines.push("👥 各組今天趟數");
    b.groups.forEach((g, n) => lines.push(`${n + 1}. ${g.name} ${g.trips} 趟（${g.members} 人）`));
  }
  if (b.stars?.length) lines.push(`⭐ 今日之星：${b.stars.map((s, n) => `${MEDAL[n]}${s.name} ${s.trips} 趟`).join("、")}`);
  if (b.badges?.length) lines.push(`🏅 新徽章：${b.badges.map((x) => `${x.name}「${x.title}」`).join("、")}`);
  lines.push("每天一趟，越跑越近 🛵");
  return lines.join("\n");
}
