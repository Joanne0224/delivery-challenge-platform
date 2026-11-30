import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/session";
import { can, isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { getActiveSettings } from "@/lib/test-mode";
import { getGroups, groupLabel } from "@/lib/data";
import { loadTeam, teamStats, visibleGroups, type TeamMember, type TeamStats } from "@/lib/team";
import { formatDate, taipeiToday, dateParts } from "@/lib/uber-time";
import { hoursLabel } from "@/lib/hours";
import { money, SHORT_RATE_NOTE } from "@/lib/earnings";
import { taipeiHM } from "@/lib/punch";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { countLogin, isFirstWeek, LOGIN_LABEL } from "@/lib/login-state";
import { DEMO_GROUP_NAME, DEMO_GROUP_NO, isDemoLeader } from "@/lib/demo-accounts";
import { demoTeam } from "@/lib/demo-team";
import { OverviewSwitch } from "@/components/overview-switch";
import { ReminderCard } from "@/components/reminder-card";
import { BattleCard } from "@/components/battle-card";
import { freezeBattle, loadBattle } from "@/lib/battle-data";
import { isFrozen } from "@/lib/uber-time";
import { seesLiveWhenFrozen } from "@/lib/permissions";

// 關懷長「我的組員」／大隊長、管理員「各組」（2026/11/21）
// - 關懷長：只看自己帶的組
// - 大隊長、管理員：全體與各組的「今天完成回報」「本週工時達標」，點一組看組員
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const me = await requireMember();
  const [settings, groups] = await Promise.all([getActiveSettings(), getGroups()]);
  // 展示關懷長（用帳號 ID 判斷）：只看程式裡的假組員，完全不讀真實名單（2026/11/23）
  const demo = isDemoLeader(me);
  const vis = demo ? { all: false, nos: [DEMO_GROUP_NO] } : visibleGroups(me, groups);
  if (!vis.nos.length) redirect("/me");

  const { group: q } = await searchParams;
  const asked = Number(q);
  const ledByMe = groups.find((g) => g.care_leader_id === me.id)?.no;
  const selected = vis.nos.includes(asked) ? asked : vis.all ? (ledByMe ?? null) : vis.nos[0];

  const today = taipeiToday(new Date());
  const battle = demo ? null : await loadBattle(today);
  const team = demo ? demoTeam(today) : await loadTeam(vis.nos, vis.all, today);
  const weekly = settings.weekly_hours_target;
  const mine = demo ? { group: DEMO_GROUP_NAME, leader: me.name } : groupLabel(groups, me.group_no);
  const groupName = (no: number) => (demo ? DEMO_GROUP_NAME : groupLabel(groups, no).group);
  const testing = settings.test_mode && !demo; // 示範帳號不顯示「測試中」
  const inGroup = selected != null ? team.filter((m) => m.group_no === selected) : [];
  const firstWeek = isFirstWeek(today, settings.comp_start);

  return (
    <>
      <AppHeader name={me.name} group={mine.group} leader={mine.leader} active="team" team={teamNavLabel(me)} showReport={isStudent(me)} showAdmin={isAdmin(me)} />
      <Page wide>
        {vis.all && isStudent(me) && <OverviewSwitch active="all" />}
        {!demo && <BattleCard b={isFrozen(new Date(), settings) && !seesLiveWhenFrozen(me) ? freezeBattle(battle!) : battle!} />}
        {/* 誰還沒登入、還沒設定：開跑第一週放最上面特別醒目，之後縮小 */}
        {!vis.all && selected != null && <Readiness list={inGroup} firstWeek={firstWeek} />}
        {vis.all && <AllReadiness team={team} firstWeek={firstWeek} />}

        <p className="rounded-3xl bg-cream px-4 py-3 text-sm font-bold">
          📅 今天 {dateParts(today).md}
          {dateParts(today).wd}・「完成回報」＝今天有回報趟數或填了工時・本週工時目標 {weekly} 小時
          {testing && "・🧪 測試中"}
        </p>

        {vis.all && (
          <>
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-black">📊 全體</h2>
                {can(me, "export_excel") && (
                  <a href="/team/export" className="flex min-h-11 items-center rounded-full bg-white px-4 font-extrabold shadow-[var(--shadow-soft)]">
                    ⬇️ 匯出 Excel（全體）
                  </a>
                )}
              </div>
              <StatsRow s={teamStats(team, weekly)} big />
            </section>

            <ReminderCard team={team} />

            <section className="space-y-3">
              <h2 className="text-xl font-black">👥 各組</h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                {groups.map((g) => {
                  const inThis = team.filter((m) => m.group_no === g.no);
                  const s = teamStats(inThis, weekly);
                  const lc = countLogin(inThis);
                  return (
                    <Link prefetch={false}
                      key={g.no}
                      href={`/team?group=${g.no}#members`}
                      className={`block rounded-[24px] p-4 shadow-[var(--shadow-soft)] transition active:scale-[0.99] ${selected === g.no ? "bg-peach outline-4 outline-offset-2 outline-fire" : "bg-white"}`}
                    >
                      <p className="font-black">
                        {g.name} <span className="text-sm font-bold text-ink/55">{s.members} 人</span>
                      </p>
                      <p className="text-xs font-bold text-ink/55">外送關懷長 {g.care_leader_name ?? "—"}</p>
                      <p className="mt-2 rounded-xl bg-bg px-2 py-1 text-center text-sm font-extrabold" aria-label={`還沒登入 ${lc.none} 人，還沒設定 ${lc.no_setup} 人，已就緒 ${lc.ready} 人`}>
                        ⚪ {lc.none}　🟡 {lc.no_setup}　🟢 {lc.ready}
                      </p>
                      {/* 四格小數字（2026/11/25）：數字放在格子中間，不靠右邊，手機上不會被右下角 📢、小騎士蓋住 */}
                      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-center">
                        <MiniStat label="今天回報" value={`${s.reportedToday ?? 0}／${s.members}`} />
                        <MiniStat label="工時達標" value={`${s.hoursMet ?? 0}／${s.members}`} sub={`${s.hoursRate ?? 0}%`} />
                        <MiniStat label="累計趟數" value={String(s.totalTrips ?? 0)} />
                        <MiniStat label="新手 達標／落後" value={`${s.noviceDone ?? 0}／${s.noviceBehind ?? 0}`} />
                      </dl>
                    </Link>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {selected != null ? (
          <GroupSection id="members" title={`${groupName(selected)} 組員`} list={inGroup} weekly={weekly} exportHref={can(me, "export_excel") ? `/team/export?group=${selected}` : null} readiness={vis.all ? <Readiness list={inGroup} firstWeek={false} open /> : null} />
        ) : (
          <Card className="text-center font-bold text-ink/65">點上面任一組，看那一組的組員 👆</Card>
        )}

        <p className="px-2 text-center text-xs leading-relaxed text-ink/50">
          本週＝Uber 週（週一到週日；第一週的趟數、工時、收入、時薪從 {formatDate(settings.comp_start)} 起算）・累計趟數 {formatDate(settings.comp_start)} 起{testing ? "（測試中不分日期）" : ""}・工時、外送收入、時薪只當個人目標，不排名
        </p>
      </Page>
    </>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-bg px-1 py-1.5">
      <dt className="text-xs font-bold text-ink/60">{label}</dt>
      <dd className="font-game text-xl font-bold leading-tight">
        {value}
        {sub && <span className="ml-1 text-sm text-ink/60">{sub}</span>}
      </dd>
    </div>
  );
}

function NameChips({ names, tone }: { names: TeamMember[]; tone: string }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {names.map((m) => (
        <li key={m.id} className={`rounded-full px-3 py-1.5 text-sm font-bold ${tone}`}>
          {m.name}
        </li>
      ))}
    </ul>
  );
}

// 關懷長：列出 ⚪ 還沒登入、🟡 還沒設定的人，方便私訊提醒
function Readiness({ list, firstWeek, open = false }: { list: TeamMember[]; firstWeek: boolean; open?: boolean }) {
  const c = countLogin(list);
  const never = list.filter((m) => m.login === "none");
  const noSetup = list.filter((m) => m.login === "no_setup");
  const pending = never.length + noSetup.length;
  const body = (
    <div className="space-y-3">
      {never.length > 0 && (
        <div>
          <p className="mb-1.5 font-extrabold">⚪ 還沒登入（{never.length} 人）</p>
          <NameChips names={never} tone="bg-white" />
        </div>
      )}
      {noSetup.length > 0 && (
        <div>
          <p className="mb-1.5 font-extrabold">🟡 登入了但還沒做首次設定（{noSetup.length} 人）</p>
          <NameChips names={noSetup} tone="bg-gold" />
        </div>
      )}
    </div>
  );
  if (!pending) return <p className="rounded-2xl bg-mint px-4 py-2.5 text-sm font-extrabold">🟢 全組 {c.ready} 人都已就緒</p>;
  if (firstWeek) {
    return (
      <section className="rounded-[24px] bg-cream p-4 ring-3 ring-gold">
        <h2 className="mb-3 text-lg font-black">📣 開跑第一週：請私訊提醒這 {pending} 位</h2>
        {body}
        <p className="mt-3 text-sm font-bold text-ink/70">🟢 已就緒 {c.ready} 人</p>
      </section>
    );
  }
  return (
    <details open={open} className="rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)]">
      <summary className="flex min-h-11 cursor-pointer items-center font-extrabold">
        登入狀況：⚪ {c.none}　🟡 {c.no_setup}　🟢 {c.ready}
      </summary>
      <div className="mt-2">{body}</div>
    </details>
  );
}

// 大隊長、管理員：全體的三種人數
function AllReadiness({ team, firstWeek }: { team: TeamMember[]; firstWeek: boolean }) {
  const c = countLogin(team);
  return (
    <section className={`rounded-[24px] p-4 ${firstWeek ? "bg-cream ring-3 ring-gold" : "bg-white shadow-[var(--shadow-soft)]"}`}>
      <h2 className={`font-black ${firstWeek ? "text-lg" : ""}`}>{firstWeek ? "📣 開跑第一週：登入狀況" : "登入狀況"}</h2>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-white px-1 py-2">
          <p className="text-sm font-extrabold">⚪ 還沒登入</p>
          <p className="font-game text-3xl font-bold">{c.none}</p>
        </div>
        <div className="rounded-2xl bg-white px-1 py-2">
          <p className="text-sm font-extrabold">🟡 還沒設定</p>
          <p className="font-game text-3xl font-bold">{c.no_setup}</p>
        </div>
        <div className="rounded-2xl bg-white px-1 py-2">
          <p className="text-sm font-extrabold">🟢 已就緒</p>
          <p className="font-game text-3xl font-bold">{c.ready}</p>
        </div>
      </div>
    </section>
  );
}

function StatsRow({ s, big }: { s: TeamStats; big?: boolean }) {
  const box = `rounded-[24px] px-4 py-3 shadow-[var(--shadow-soft)] ${big ? "lg:py-4" : ""}`;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className={`${box} bg-white`}>
        <p className="text-sm font-extrabold text-ink/65">✅ 今天完成回報</p>
        <p className="font-game text-3xl font-bold">
          {s.reportedToday}
          <span className="text-lg text-ink/55">／{s.members}</span>
        </p>
      </div>
      <div className={`${box} bg-cream`}>
        <p className="text-sm font-extrabold text-ink/65">⏱️ 本週工時達標</p>
        <p className="font-game text-3xl font-bold">
          {s.hoursMet}
          <span className="text-lg text-ink/55">／{s.members}</span>
          <span className="ml-2 text-xl">{s.hoursRate}%</span>
        </p>
      </div>
    </div>
  );
}

function GroupSection({ id, title, list, weekly, exportHref, readiness }: { id: string; title: string; list: TeamMember[]; weekly: number; exportHref: string | null; readiness: ReactNode }) {
  const s = teamStats(list, weekly);
  const notYet = list.filter((m) => !m.reportedToday);
  const noIncome = list.filter((m) => m.earn.missing.length);
  return (
    <section id={id} className="scroll-mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-black">
          👥 {title}（{list.length} 人）
        </h2>
        {exportHref && (
          <a href={exportHref} className="flex min-h-11 items-center rounded-full bg-white px-4 font-extrabold shadow-[var(--shadow-soft)]">
            ⬇️ 匯出 Excel
          </a>
        )}
      </div>
      {readiness}
      <StatsRow s={s} />

      <Card>
        <p className="mb-2 font-extrabold">⏳ 今天還沒回報（{notYet.length} 人）</p>
        {notYet.length ? (
          <ul className="flex flex-wrap gap-2">
            {notYet.map((m) => (
              <li key={m.id} className="rounded-full bg-peach px-3 py-1.5 text-sm font-bold">
                {m.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-bold text-ink/65">🎉 全組今天都回報了！</p>
        )}
        {/* 收入未填（2026/11/22）：這週今天以前，有回報趟數但外送收入或上線時間沒填 */}
        {noIncome.length > 0 && (
          <>
            <p className="mb-2 mt-4 font-extrabold">💰 收入未填（{noIncome.length} 人）</p>
            <ul className="flex flex-wrap gap-2">
              {noIncome.map((m) => (
                <li key={m.id} className="rounded-full bg-[#FFE4E0] px-3 py-1.5 text-sm font-bold">
                  {m.name}・{m.earn.missing.length} 天
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {list.map((m) => (
          <MemberCard key={m.id} m={m} weekly={weekly} />
        ))}
      </div>
    </section>
  );
}

const NOVICE: Record<string, { icon: string; label: string; cls: string }> = {
  done: { icon: "🎉", label: "已完成", cls: "bg-gold" },
  on_track: { icon: "🟢", label: "跟得上", cls: "bg-[#DDF3E4]" },
  behind: { icon: "🔴", label: "落後", cls: "bg-[#FFE4E0]" },
  expired: { icon: "🔴", label: "已過截止日", cls: "bg-[#FFE4E0]" },
  not_registered: { icon: "⏳", label: "還沒註冊 Uber", cls: "bg-mist" },
};

function MemberCard({ m, weekly }: { m: TeamMember; weekly: number }) {
  const p = Math.min(1, m.weekMinutes / (weekly * 60));
  const nv = m.novice ? NOVICE[m.novice.status] : null;
  return (
    <div className="rounded-[24px] bg-white p-4 shadow-[var(--shadow-soft)]">
      <div className="flex items-start justify-between gap-2">
        <p className="font-black">
          {m.name}
          {m.isLeader && <span className="ml-1.5 rounded-full bg-cream px-2 py-0.5 text-xs font-bold">關懷長</span>}
        </p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-black ${m.reportedToday ? "bg-[#DDF3E4]" : "bg-peach"}`}>
          {m.reportedToday ? `✅ 今天 ${m.todayTrips} 趟` : "⏳ 今天還沒回報"}
        </span>
      </div>
      {m.onDutySince && <p className="mt-1.5 inline-block rounded-full bg-gold px-2.5 py-0.5 text-xs font-black">🛵 外送中・{taipeiHM(Date.parse(m.onDutySince))} 開始</p>}

      <div className="mt-3">
        <div className="mb-1 flex items-baseline justify-between text-sm font-bold">
          <span className="text-ink/65">⏱️ 本週工時</span>
          <span>
            <b className="font-game text-lg">{hoursLabel(m.weekMinutes)}</b> / {weekly} 小時{p >= 1 && " 🎉"}
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-mist">
          <div className={`h-full rounded-full ${p >= 1 ? "bg-gold" : "bg-fire"}`} style={{ width: `${p * 100}%` }} />
        </div>
      </div>

      <p className="mt-2 text-sm font-bold text-ink/65">
        🛵 本週 {m.weekTrips} 趟・累計 {m.totalTrips} 趟
      </p>
      {/* 外送收入與時薪（只算外送時間和收入都有填的日子；不排名）；時薪含分配到本週的補貼（2026/11/28 算進補的那兩週）；補貼入帳總額含只記金額的部分 */}
      <div className="mt-2 rounded-2xl bg-bg px-3 py-2 text-sm font-bold">
        <p>
          💰 本週外送收入 {money(m.earn.income)}
          {m.earn.extra > 0 && (
            <span className="text-ink/65">
              ・補貼 {money(m.earn.extra)}
              <span className="text-xs">（{m.extraFor}）</span>
            </span>
          )}
          {m.earn.rate != null && (
            <span className="text-ink/65">
              ・時薪 {money(m.earn.rate)}
              {m.earn.extra > 0 && <span className="text-xs">（含補貼）</span>}
            </span>
          )}
          {m.earn.rateShort && <span className="text-ink/65">・時薪 —<span className="text-xs">（{SHORT_RATE_NOTE}）</span></span>}
          {m.earn.perTrip != null && <span className="text-ink/65">・每趟 {money(m.earn.perTrip)}</span>}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink/60">
          本週 {m.earn.completeDays}／{m.earn.workDays} 天資料完整
          {m.earn.missing.length > 0 && <span className="rounded-full bg-[#FFE4E0] px-2 py-0.5 font-black text-[#B23A2E]">收入未填 {m.earn.missing.length} 天</span>}
          {m.extraTotal > 0 && <span>・補貼入帳總額 {money(m.extraTotal)}</span>}
        </p>
      </div>
      {!m.setupDone ? (
        <p className="mt-2 rounded-2xl bg-mist px-3 py-1.5 text-sm font-bold">{LOGIN_LABEL[m.login]}</p>
      ) : (
        m.novice &&
        nv && (
          <p className={`mt-2 rounded-2xl px-3 py-1.5 text-sm font-bold ${nv.cls}`}>
            新手 80 趟：{nv.icon} {nv.label}
            {m.novice.status !== "not_registered" && `・${m.novice.done} 趟`}
            {(m.novice.status === "on_track" || m.novice.status === "behind") && `・剩 ${m.novice.daysLeft} 天`}
          </p>
        )
      )}
    </div>
  );
}
