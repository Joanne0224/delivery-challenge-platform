// 排行榜排序（純計算，有測試：standings.test.ts）
// - 依總趟數由多到少
// - 同分：先完成回報的排前面（last_report_at 早的在前，用伺服器時間），名次依序遞延、不並列
// - 還沒有趟數的人不給名次，排在最後

export type StandingRow = {
  member_id: string;
  name: string;
  group_no: number | null;
  total: number;
  last_report_at: string | null;
};

export type RankedRow = StandingRow & { rank: number | null };

export function rankStandings(rows: StandingRow[]): RankedRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    const ta = a.last_report_at ? Date.parse(a.last_report_at) : Infinity;
    const tb = b.last_report_at ? Date.parse(b.last_report_at) : Infinity;
    if (ta !== tb) return ta - tb;
    return a.name.localeCompare(b.name, "zh-Hant");
  });
  let rank = 0;
  return sorted.map((r) => ({ ...r, rank: r.total > 0 ? ++rank : null }));
}

export type GroupRow = { group_no: number; members: number; total: number; average: number; rank: number };

// 各組排名：全組總趟數，附人數與平均；待分組的不算
export function rankGroups(rows: StandingRow[], groupNos: number[]): GroupRow[] {
  const groups = groupNos.map((no) => {
    const mine = rows.filter((r) => r.group_no === no);
    const total = mine.reduce((s, r) => s + r.total, 0);
    return { group_no: no, members: mine.length, total, average: mine.length ? Math.round((total / mine.length) * 10) / 10 : 0 };
  });
  groups.sort((a, b) => b.total - a.total || a.group_no - b.group_no);
  return groups.map((g, i) => ({ ...g, rank: i + 1 }));
}

// 排行榜最上面「我的名次」卡（2026/11/21）
// - 超過前一名要再跑幾趟：同分時先回報的排前面，所以要「多 1 趟」才超過
// - 入圍：前 finalistCount 名；不在的話，要超過目前最後一位入圍者還差幾趟
export type MyStanding =
  | { kind: "absent" } // 沒參加排名
  | {
      kind: "in";
      rank: number | null; // 還沒有趟數＝null
      total: number;
      toPassAhead: number | null; // 再幾趟超過前一名（第 1 名、或還沒趟數時＝null）
      leadOverNext: number | null; // 第 1 名領先第 2 名幾趟
      qualified: boolean;
      toQualify: number | null; // 再幾趟入圍（已入圍＝null）
    };

export function myStanding(rows: RankedRow[], memberId: string, finalistCount: number): MyStanding {
  const ranked = rows.filter((r) => r.rank != null);
  const me = rows.find((r) => r.member_id === memberId);
  if (!me) return { kind: "absent" };
  const rank = me.rank;
  const qualified = rank != null && rank <= finalistCount;
  const ahead = rank != null && rank > 1 ? ranked[rank - 2] : null;
  const next = rank === 1 ? ranked[1] : null;
  const lastIn = ranked.length >= finalistCount ? ranked[finalistCount - 1] : null;
  return {
    kind: "in",
    rank,
    total: me.total,
    toPassAhead: ahead ? ahead.total - me.total + 1 : null,
    leadOverNext: rank === 1 ? me.total - (next?.total ?? 0) : null,
    qualified,
    // 還沒滿 15 個有趟數的人：回報 1 趟就入圍
    toQualify: qualified ? null : lastIn ? lastIn.total - me.total + 1 : 1,
  };
}
