import { requireMember } from "@/lib/session";
import { isAdmin, isStudent, seesLiveWhenFrozen, teamNavLabel } from "@/lib/permissions";
import { getActiveSettings, rankingRange } from "@/lib/test-mode";
import { getFrozenStandings, getGroups, getStandings, groupLabel } from "@/lib/data";
import { supabaseUrl } from "@/lib/supabase-url";
import { LiveRefresh } from "@/components/live-refresh";
import { LeaderboardSwitch } from "./switch";
import { toggleLiveWhenFrozenAction } from "./actions";
import { myStanding, rankGroups, type MyStanding, type RankedRow } from "@/lib/standings";
import { formatDate, formatDateTime, isFrozen } from "@/lib/uber-time";
import { TIE_RULE, UBER_FIRST } from "@/lib/texts";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { ConfettiBits, CrownSvg, PlaceCoin } from "@/components/podium-bits";

// 金、銀、銅（漸層在 globals.css .podium-*；2026/11/21 改成有慶祝感的漸層）
// 2026/11/25 改版階段 2：獎牌 emoji 換成 SVG 皇冠＋名次圓牌，第 1 名最高、光暈會呼吸，上方彩帶碎片
const PODIUM = [
  // 階梯：第 1 名最高、第 2 名次之、第 3 名最矮（2026/11/25 使用者要求；固定高度，內容多也不會撐成一樣高）
  { medal: "🥇", tone: "gold", h: "h-[252px] pt-8" },
  { medal: "🥈", tone: "silver", h: "h-[222px] pt-6" },
  { medal: "🥉", tone: "bronze", h: "h-[198px] pt-5" },
] as const;

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const { tab } = await searchParams;
  const [settings, groups] = await Promise.all([getActiveSettings(), getGroups()]);
  const frozen = isFrozen(new Date(), settings);
  const { group, leader } = groupLabel(groups, me.group_no);
  const header = <AppHeader name={me.name} group={group} leader={leader} active="leaderboard" showReport={isStudent(me)} showAdmin={isAdmin(me)} team={teamNavLabel(me)} />;

  // 蓋牌（1/9 起，2026/11/21 使用者確認）：
  // - 學員、關懷長看到的公開排行榜停在蓋牌前那一刻（不會再變，所以也不用自動更新）
  // - 管理員和選擇要看的大隊長，照樣看即時名次、照樣自動更新
  // - 學員自己的累計趟數、新手進度、工時在首頁照常更新
  const live = !frozen || seesLiveWhenFrozen(me);
  const range = rankingRange(settings);
  const { rows, computedAt, version } = live ? await getStandings() : await getFrozenStandings(range.start, range.end, settings.freeze_at);
  const isBigLeader = me.roles.includes("大隊長");
  // 大隊長的開關：蓋牌前一週就出現，讓他先決定
  const showToggle = isBigLeader && Date.now() >= new Date(settings.freeze_at).getTime() - 7 * 86400_000;
  const groupName = (no: number | null) => groupLabel(groups, no).group;
  const ranked = rows.filter((r) => r.rank != null);
  const waiting = rows.filter((r) => r.rank == null);
  const split = settings.prize_split;
  const finalists = settings.finalist_count;
  const mine = myStanding(rows, me.id, finalists);
  const rowProps = (r: RankedRow) => ({ row: r, place: r.rank!, mine: r.member_id === me.id, groupName });

  // 版面（2026/11/21）：最上面「我的名次」；手機用分頁切換個人／各組；
  // 電腦（lg）個人排行在左、各組排名在右同時看到，不用一路往下捲
  return (
    <>
      {header}
      <Page wide>
        {live && <LiveRefresh version={version} supabaseUrl={supabaseUrl()} publicKey={process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ""} />}

        {frozen && (
          <Card className="bg-cream text-center">
            <p className="text-4xl" aria-hidden>
              🙈
            </p>
            <h2 className="mt-1 text-lg font-black">最後一週蓋牌中</h2>
            <p className="mt-1 text-sm font-bold text-ink/70">
              {live
                ? "你看到的是即時名次；學員和關懷長看到的排行榜停在蓋牌前那一刻。"
                : `排行榜停在蓋牌前那一刻（${formatDateTime(new Date(settings.freeze_at))}），最終名次在結業典禮公布。你自己的累計趟數在首頁照常更新。`}
            </p>
          </Card>
        )}

        {showToggle && (
          <form action={toggleLiveWhenFrozenAction} className="flex flex-wrap items-center justify-between gap-2 rounded-[24px] bg-white px-4 py-3 shadow-[var(--shadow-soft)]">
            <span className="text-sm font-bold">
              🔍 大隊長：蓋牌週要看最新排名嗎？目前<b className="mx-1">{me.view_live_when_frozen ? "要看" : "不看"}</b>（預設不看）
            </span>
            <button className="min-h-11 rounded-full bg-peach px-4 text-sm font-extrabold">{me.view_live_when_frozen ? "改成不看" : "改成要看"}</button>
          </form>
        )}

        {(mine.kind === "in" || isStudent(me)) && <MyRankCard s={mine} finalists={finalists} frozen={!live} />}

        <p className="rounded-3xl bg-cream px-4 py-3 text-sm font-bold">⏱️ {TIE_RULE}</p>

        <LeaderboardSwitch
          initial={tab === "groups" ? "groups" : "me"}
          individual={
          <div className="space-y-4">
            <h2 className="hidden text-xl font-black lg:block">🙋 個人排行</h2>
            {/* 前三名頒獎台：2、1、3 */}
            <div className="relative grid grid-cols-3 items-end gap-2.5 pt-9 lg:gap-4">
              {ranked.length > 0 && <ConfettiBits className="top-1" />}
              {[1, 0, 2].map((i) => (
                <PodiumCard key={i} place={i} row={ranked[i]} prize={split[i]} mine={ranked[i]?.member_id === me.id} groupName={groupName} />
              ))}
            </div>

            {/* 第 4、5 名：皇冠＋獎金（空位也顯示） */}
            {[3, 4].map((i) => (
              <RowCard key={i} row={ranked[i]} place={i + 1} crown prize={split[i]} mine={ranked[i]?.member_id === me.id} groupName={groupName} />
            ))}

            {/* 第 6～15 名 */}
            {ranked.length > 5 && (
              <div className="space-y-2">
                {ranked.slice(5, finalists).map((r) => (
                  <RowCard key={r.member_id} {...rowProps(r)} />
                ))}
              </div>
            )}

            {/* 入圍線 */}
            <div className="flex items-center gap-2 py-1" role="separator">
              <span className="h-1 flex-1 rounded-full bg-[repeating-linear-gradient(90deg,var(--fire)_0_10px,transparent_10px_16px)]" />
              <span className="shrink-0 rounded-full bg-fire px-3 py-1 text-sm font-black text-white shadow-[var(--shadow-pop)]">
                🎯 以上 {finalists} 名為入圍者
              </span>
              <span className="h-1 flex-1 rounded-full bg-[repeating-linear-gradient(90deg,var(--fire)_0_10px,transparent_10px_16px)]" />
            </div>
            {ranked.length < finalists && <p className="-mt-2 text-center text-xs font-bold text-ink/55">目前 {ranked.length} 人上榜，回報就有機會入圍！</p>}

            {/* 第 16 名以後：預設收起來 */}
            {ranked.length > finalists && (
              <details className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center rounded-full bg-white font-extrabold shadow-[var(--shadow-soft)] [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">
                    展開全部（第 {finalists + 1} 名以後，還有 {ranked.length - finalists} 人）▾
                  </span>
                  <span className="hidden group-open:inline">收起來 ▴</span>
                </summary>
                <div className="mt-3 space-y-2">
                  {ranked.slice(finalists).map((r) => (
                    <RowCard key={r.member_id} {...rowProps(r)} />
                  ))}
                </div>
              </details>
            )}

            {waiting.length > 0 && (
              <Card>
                <p className="mb-3 font-extrabold">🚦 等待開跑（{waiting.length} 人）</p>
                <ul className="flex flex-wrap gap-2">
                  {waiting.map((r) => (
                    <li
                      key={r.member_id}
                      className={`rounded-full px-3 py-1.5 text-sm font-bold ${r.member_id === me.id ? "bg-fire text-white ring-3 ring-fire ring-offset-2" : "bg-bg text-ink/70"}`}
                    >
                      {r.name}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-ink/50">回報第一趟就會出現在上面的名次裡。</p>
              </Card>
            )}
          </div>
          }
          groups={
          // 各組排名（電腦上一直顯示在右邊、捲動時黏著）
          <div className="space-y-2.5">
            <h2 className="mb-4 hidden text-xl font-black lg:block">👥 各組排名</h2>
            {rankGroups(rows, groups.map((g) => g.no)).map((g) => {
              const top = g.rank <= 3 && g.total > 0;
              return (
                <div
                  key={g.group_no}
                  className={`flex min-h-16 items-center gap-3 rounded-[24px] px-4 py-3 ${top ? `podium-${PODIUM[g.rank - 1].tone}` : "bg-white shadow-[var(--shadow-soft)]"} ${g.group_no === me.group_no ? "outline-4 outline-offset-3 outline-fire" : ""}`}
                >
                  <span className="w-9 text-center font-game text-2xl font-bold">{top ? PODIUM[g.rank - 1].medal : g.rank}</span>
                  <span className="flex-1">
                    <span className="font-extrabold">{groupName(g.group_no)}</span>
                    {g.group_no === me.group_no && <span className="ml-1.5 rounded-full bg-fire px-2 text-xs font-black text-white">我的組</span>}
                    <span className={`block text-xs font-bold ${top ? "text-ink" : "text-ink/55"}`}>
                      {g.members} 人・平均 {g.average} 趟
                    </span>
                  </span>
                  <span className="font-game text-2xl font-bold">{g.total}</span>
                </div>
              );
            })}
          </div>
          }
        />

        <p className="px-2 text-center text-xs leading-relaxed text-ink/50">
          {settings.test_mode ? "🧪 測試中：不分日期都算，測試結束後清除" : `${formatDate(settings.comp_start)} 起累計・目前名次為暫定，入圍者截圖核對後才確認`}
          <br />
          前五名分獎金池 {split.join("%／")}%・前 {finalists} 名入圍・{live ? "更新於" : "停在"} {formatDateTime(new Date(computedAt))}
          <br />
          {UBER_FIRST}
        </p>
      </Page>
    </>
  );
}

// 排行榜最上面「我的名次」：第幾名、幾趟、離前一名差幾趟、入圍了沒（2026/11/21）
function MyRankCard({ s, finalists, frozen }: { s: MyStanding; finalists: number; frozen: boolean }) {
  if (s.kind === "absent") {
    return <Card className="text-center font-bold text-ink/70">你這次沒有參加排名，一樣可以看大家的成績 🙌</Card>;
  }
  return (
    <section className="dawn flex items-center gap-4 rounded-[28px] px-5 py-4 text-white shadow-[var(--shadow-soft)]">
      <div className="w-16 shrink-0 text-center">
        <p className="title-glow text-xs font-black">{frozen ? "蓋牌前名次" : "我的名次"}</p>
        <p className="title-glow mt-1 font-game text-5xl font-bold leading-none">{s.rank ?? "—"}</p>
        {s.rank != null && <p className="title-glow text-xs font-black">名</p>}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5 rounded-2xl bg-white/90 px-4 py-3 text-ink">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-extrabold">
          <span>
            累計 <b className="font-game text-2xl">{s.total}</b> 趟
          </span>
          {s.qualified ? (
            <span className="rounded-full bg-gold px-2 py-0.5 text-sm font-black">🎯 入圍中</span>
          ) : (
            <span className="rounded-full bg-peach px-2 py-0.5 text-sm font-black">離入圍還差 {s.toQualify} 趟</span>
          )}
        </p>
        <p className="text-sm font-bold">
          {s.rank == null
            ? "回報第一趟就上榜！"
            : s.rank === 1
              ? `👑 目前第一！領先第 2 名 ${s.leadOverNext} 趟`
              : `🔥 再 ${s.toPassAhead} 趟就超過第 ${s.rank - 1} 名`}
        </p>
        {!s.qualified && <p className="text-xs font-bold text-ink/60">前 {finalists} 名入圍</p>}
      </div>
    </section>
  );
}

function PodiumCard({ place, row, prize, mine, groupName }: { place: number; row?: RankedRow; prize: number; mine: boolean; groupName: (n: number | null) => string }) {
  const p = PODIUM[place];
  const first = place === 0;
  return (
    <div
      className={`animate-rise relative flex flex-col items-center rounded-[26px] px-1.5 pb-3 text-center font-bold text-ink ${row ? `podium-${p.tone}` : `podium-${p.tone}-empty`} ${first && row ? "podium-glow" : ""} ${p.h} ${mine ? "outline-4 outline-offset-3 outline-fire" : ""}`}
    >
      <CrownSvg className={`absolute ${first ? "-top-7 h-9 w-12" : "-top-5 h-7 w-9"} drop-shadow-[0_2px_2px_rgb(0_0_0/0.15)]`} />
      {first && (
        <>
          <span className="sparkle absolute left-2.5 top-2.5 text-sm" aria-hidden>
            ✨
          </span>
          <span className="sparkle absolute right-2.5 top-9 text-xs [animation-delay:0.9s]" aria-hidden>
            ✨
          </span>
        </>
      )}
      <PlaceCoin place={place + 1} tone={p.tone} big={first} />
      {row ? (
        <>
          <p className="mt-1.5 w-full truncate font-black">{row.name}</p>
          <p className="text-xs font-bold">{groupName(row.group_no)}</p>
          {mine && <span className="mt-1 rounded-full bg-fire px-2 text-xs font-black text-white">👉 我</span>}
          <p className={`mt-1 font-game font-bold leading-none ${first ? "text-4xl" : "text-3xl"}`}>
            {row.total}
            <span className="ml-0.5 text-xs">趟</span>
          </p>
        </>
      ) : (
        <p className="mt-2 mb-2 text-sm font-black">等你上榜 🛵</p>
      )}
      <span className="mt-auto translate-y-1 rounded-full bg-white/90 px-2 py-0.5 text-xs font-black">🎁 獎金 {prize}%</span>
    </div>
  );
}

function RowCard({ row, place, crown, prize, mine, groupName }: { row?: RankedRow; place: number; crown?: boolean; prize?: number; mine: boolean; groupName: (n: number | null) => string }) {
  // 第 4、5 名淡突破橘漸層；自己那一列：淡橘底＋粗橘框（用 outline，不會被金色光暈蓋掉）＋「👉 我」，捲動時一眼找到
  const bg = mine ? "bg-peach outline-4 outline-offset-3 outline-fire" : crown ? (row ? "podium-fire" : "podium-fire-empty") : "bg-white shadow-[var(--shadow-soft)]";
  return (
    <div className={`flex min-h-16 items-center gap-3 rounded-[24px] px-4 py-2.5 ${bg}`}>
      <span className="relative w-9 text-center font-game text-2xl font-bold">
        {crown && <CrownSvg className="absolute -top-4 left-1/2 h-4 w-5 -translate-x-1/2" />}
        {place}
      </span>
      <span className="min-w-0 flex-1">
        {row ? (
          <>
            <span className="font-extrabold">{row.name}</span>
            {mine && <span className="ml-1.5 rounded-full bg-fire px-2 text-xs font-black text-white">👉 我</span>}
            <span className={`block text-xs font-bold ${crown || mine ? "text-ink" : "text-ink/50"}`}>{groupName(row.group_no)}</span>
          </>
        ) : (
          <span className="font-black">等你上榜 🛵</span>
        )}
      </span>
      {prize != null && <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-black">🎁 {prize}%</span>}
      {row && <span className="w-12 text-right font-game text-2xl font-bold">{row.total}</span>}
    </div>
  );
}
