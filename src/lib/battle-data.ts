import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./supabase";
import { getGroups, getStandings, MEMBERS_TAG, STANDINGS_TAG, TEAM_TAG } from "./data";
import { getActiveSettings } from "./test-mode";
import { computeNovice } from "./novice";
import { kingBadges, kingThresholds, newlyEarned, noviceBadges } from "./badges";
import { inCompetition } from "./home";
import { buildBattle, type Battle, type BattleBadge, type BattlePerson } from "./battle";

// 今日戰報的資料（2026/11/25）：只讀今天的回報、今天的工作卡、名單，全站共用暫存 60 秒；
// 有人回報、填工作卡、改名單時清掉。蓋牌與否在顯示時才決定（freezeBattle）。
// 用量：每次重算約 4～5 個小查詢（今天的回報通常不到 200 筆），不吃 Realtime。
export const loadBattle = unstable_cache(
  async (today: string): Promise<Battle> => {
    const settings = await getActiveSettings();
    const [{ data: members, error: me }, { data: reports, error: re }, { data: hours, error: he }, groups, standings] = await Promise.all([
      db().from("members").select("id, name, group_no, roles, competes").is("left_at", null).eq("is_test", false).contains("roles", ["學員"]),
      db().from("reports").select("member_id, trips, updated_at").eq("report_date", today),
      db().from("work_hours").select("member_id, uber_minutes, job_minutes").eq("work_date", today),
      getGroups(),
      getStandings(),
    ]);
    if (me) throw me;
    if (re) throw re;
    if (he) throw he;
    const ids = new Set((members ?? []).map((m) => m.id as string));
    const people: BattlePerson[] = (members ?? []).map((m) => {
      const mine = (reports ?? []).filter((r) => r.member_id === m.id);
      const trips = mine.reduce((s, r) => s + (r.trips as number), 0);
      const h = (hours ?? []).find((x) => x.member_id === m.id);
      return {
        id: m.id,
        name: m.name,
        group_no: m.group_no,
        competes: m.competes,
        trips,
        lastAt: mine.map((r) => r.updated_at as string).sort().at(-1) ?? null,
        reported: trips > 0 || (!!h && h.uber_minutes + h.job_minutes > 0),
      };
    });

    // 今天新拿到的徽章：外送王累計（累計 vs 扣掉今天）、新手里程碑（含今天 vs 不含今天）
    const badges: BattleBadge[] = [];
    const counts = inCompetition(today, settings.comp_start, settings.comp_end, settings.test_mode);
    const t = kingThresholds(settings.king_badge_thresholds);
    for (const p of people) {
      const total = standings.rows.find((r) => r.member_id === p.id)?.total;
      if (total == null || !p.trips || !counts) continue;
      for (const b of newlyEarned(kingBadges(total - p.trips, t), kingBadges(total, t))) badges.push({ name: p.name, title: b.title });
    }
    const todayIds = people.filter((p) => p.trips > 0).map((p) => p.id);
    if (todayIds.length) {
      const { data: obs } = await db().from("onboarding").select("member_id, prior_uber, registered_on, start_trips, start_as_of").in("member_id", todayIds).eq("prior_uber", false).not("registered_on", "is", null);
      const novices = (obs ?? []).filter((o) => ids.has(o.member_id));
      if (novices.length) {
        const from = novices.map((o) => o.registered_on as string).sort()[0];
        const { data: rs } = await db().from("reports").select("member_id, report_date, trips").in("member_id", novices.map((o) => o.member_id)).gte("report_date", from).lte("report_date", today);
        for (const o of novices) {
          const mine = (rs ?? []).filter((r) => r.member_id === o.member_id);
          const calc = (list: typeof mine) =>
            computeNovice({ registeredOn: o.registered_on, startTrips: o.start_trips ?? 0, startAsOf: o.start_as_of, reports: list, today, days: settings.novice_days, target: settings.novice_target }).done;
          const name = people.find((p) => p.id === o.member_id)!.name;
          for (const b of newlyEarned(noviceBadges(calc(mine.filter((r) => r.report_date !== today)), settings.novice_target), noviceBadges(calc(mine), settings.novice_target))) {
            badges.push({ name, title: `新手 ${b.title}` });
          }
        }
      }
    }

    const asOf = new Date(Date.now() + 8 * 3600_000).toISOString().slice(11, 16);
    return buildBattle({ date: today, asOf, frozen: false, people, groups: groups.map((g) => ({ no: g.no, name: g.name })), badges });
  },
  ["battle-v1"],
  { revalidate: 60, tags: [STANDINGS_TAG, TEAM_TAG, MEMBERS_TAG] },
);

// 蓋牌中、而且這個人不看即時名次：只留今天回報人數
export function freezeBattle(b: Battle): Battle {
  return { ...b, frozen: true, total: null, groups: null, stars: null, badges: null };
}
