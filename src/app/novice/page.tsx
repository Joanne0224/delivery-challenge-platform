import { redirect } from "next/navigation";
import Link from "next/link";
import { requireMember } from "@/lib/session";
import { isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { getActiveSettings } from "@/lib/test-mode";
import { getGroups, getMyReports, getOnboarding, groupLabel } from "@/lib/data";
import { computeNovice, type NoviceProgress } from "@/lib/novice";
import { formatDate, taipeiToday } from "@/lib/uber-time";
import { nextNoviceBonus, NOVICE_BONUS, REFERRAL_BONUS } from "@/lib/home";
import { money } from "@/lib/earnings";
import { Card, CardTitle, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { RiderIcon } from "@/components/rider-icon";
import { Confetti } from "@/components/confetti";
import { BadgeShelf } from "@/components/badge-shelf";
import { noviceBadges } from "@/lib/badges";

// 新手 80 趟（2026/11/25 改版階段 2）：
// 橘色主角區（大字 N / 80 趟＋騎行路線：1、20、40、60、80 五站，小騎士停在目前位置，下面標獎金）
// → 還差／剩下／每天跑 → 下一站 → 我的新手獎金（第二重新手獎勵、第一重推薦獎金，都寫還差幾趟）→ 徽章 → 截止日、註冊日
export default async function NovicePage() {
  const me = await requireMember();
  if (!isStudent(me)) redirect("/leaderboard");
  const onboarding = await getOnboarding(me.id);
  if (!onboarding) redirect("/setup");
  if (onboarding.prior_uber) redirect("/me");

  const [settings, reports, groups] = await Promise.all([getActiveSettings(), getMyReports(me.id), getGroups()]);
  const { group, leader } = groupLabel(groups, me.group_no);
  const target = settings.novice_target;
  const p = computeNovice({
    registeredOn: onboarding.registered_on,
    startTrips: onboarding.start_trips ?? 0,
    startAsOf: onboarding.start_as_of,
    reports,
    today: taipeiToday(new Date()),
    days: settings.novice_days,
    target,
  });
  const active = p.status === "on_track" || p.status === "behind";
  const bonus = active ? nextNoviceBonus(p.done) : null;
  const pct = Math.min(100, Math.round((p.done / target) * 100));

  return (
    <>
      <AppHeader name={me.name} group={group} leader={leader} showAdmin={isAdmin(me)} team={teamNavLabel(me)} />
      <Page>
        <Hero p={p} target={target} pct={pct} memberId={me.id} />

        {p.status === "not_registered" ? (
          <Card className="bg-cream">
            <p className="font-black">🚦 還沒填 Uber 註冊日</p>
            <p className="mt-1 text-sm font-bold text-ink/70">註冊好之後到「我的設定」補填，就會開始 {settings.novice_days} 天的旅程。</p>
            <Link prefetch={false} href="/setup" className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-fire font-black text-white">
              去我的設定 ›
            </Link>
          </Card>
        ) : (
          <>
            {active && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <Tile tone="bg-peach" label="還差" value={p.remaining} unit="趟" />
                <Tile tone="bg-cream" label="剩下" value={p.daysLeft} unit="天" />
                <Tile tone="bg-mist" label="每天跑" value={p.perDay ?? 0} unit="趟" />
              </div>
            )}
            {p.status === "expired" && (
              <Card className="text-center">
                <p className="font-black">新手期限已過（截止 {formatDate(p.deadline!)}）</p>
                <p className="mt-1 text-sm font-bold text-ink/70">已完成 {p.done} 趟，繼續衝外送王！</p>
              </Card>
            )}
            {bonus && <NextStop at={nextStation(p.done, target)} bonus={bonus} done={p.done} />}
          </>
        )}

        <BonusCard done={p.done} target={target} days={settings.novice_days} />

        <Card>
          <CardTitle icon="🏅">我的徽章</CardTitle>
          <BadgeShelf sections={[{ title: `新手 ${target} 趟里程碑`, badges: noviceBadges(p.done, target) }]} />
        </Card>

        {p.deadline && (
          <Card>
            <dl className="space-y-2 font-extrabold">
              <div className="flex items-center justify-between">
                <dt>⏳ 截止日</dt>
                <dd className="text-fire-dark">{formatDate(p.deadline)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>🗓️ 註冊日</dt>
                <dd>{onboarding.registered_on ? formatDate(onboarding.registered_on) : "—"}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm font-bold text-ink/60">
              截止時間和獎勵金額以 Uber App 為準。{leader ? `跑滿 ${target} 趟記得跟外送關懷長 ${leader} 說！` : ""}
            </p>
          </Card>
        )}
      </Page>
    </>
  );
}

const STATIONS = (target: number) => [1, 20, 40, 60, target];
const nextStation = (done: number, target: number) => STATIONS(target).find((s) => s > done) ?? target;

function cheer(p: NoviceProgress, pct: number): string {
  if (p.status === "done") return "🎉 新手畢業！記得跟關懷長說";
  if (p.status === "expired") return "新手期限過了，外送王繼續衝！";
  if (p.status === "not_registered") return "填好註冊日就出發";
  if (p.done === 0) return "第一趟就拿 $200，出發吧！";
  if (pct >= 75) return "最後衝刺，終點就在前面！";
  if (pct >= 55) return "過半了，火力全開 🔥";
  if (pct >= 45) return "快到一半了，繼續衝！";
  return `已經走了 ${pct}%，繼續衝！`;
}

// 主角區：大字＋騎行路線（五站；小騎士在目前位置；下面標獎金）
function Hero({ p, target, pct, memberId }: { p: NoviceProgress; target: number; pct: number; memberId: string }) {
  const stations = STATIONS(target);
  const bonusAt = new Map<number, number>(NOVICE_BONUS.map((b) => [b.trips === 80 ? target : b.trips, b.amount]));
  const pos = (s: number) => (s / target) * 100;
  const edge = (s: number) => (s === stations[0] ? "left-0" : s === target ? "right-0" : "left-1/2 -translate-x-1/2");
  return (
    <section className="dawn relative overflow-hidden rounded-[32px] px-5 pb-6 pt-5 text-white shadow-[var(--shadow-soft)]">
      {p.status === "done" && <Confetti onceKey={`novice-done-${memberId}`} />}
      <p className="title-glow text-center font-game font-bold leading-none">
        <span className="text-7xl">{p.done}</span>
        <span className="ml-1 text-3xl">/ {target} 趟</span>
      </p>
      <p className="title-glow mt-2 text-center text-lg font-black">{cheer(p, pct)}</p>

      {p.status !== "not_registered" && (
        <div className="relative mx-3 mb-8 mt-12" role="img" aria-label={`已完成 ${p.done} 趟，共 ${target} 趟`}>
          <div className="h-3 rounded-full bg-white/35" />
          <div className="absolute inset-y-0 left-0 rounded-full bg-white" style={{ width: `${pct}%` }} />
          {stations.map((s) => {
            const reached = p.done >= s;
            const amount = bonusAt.get(s);
            return (
              <div key={s} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos(s)}%` }}>
                <span className={`flex size-8 items-center justify-center rounded-full font-game text-xs font-bold ring-3 ${reached ? "bg-gold text-ink ring-white" : "bg-white text-fire-dark ring-white/60"}`}>{s}</span>
                {amount && (
                  <span className={`absolute ${edge(s)} top-10 whitespace-nowrap rounded-full px-1.5 text-xs font-black ${reached ? "bg-white text-fire-dark" : "bg-white/25 text-white"}`}>
                    🎁{money(amount)}
                  </span>
                )}
              </div>
            );
          })}
          <span className="absolute -top-12 -translate-x-1/2 transition-[left] duration-700" style={{ left: `${Math.max(3, Math.min(97, pct))}%` }} aria-hidden>
            <RiderIcon still className="size-11 drop-shadow" />
          </span>
        </div>
      )}
    </section>
  );
}

function Tile({ tone, label, value, unit }: { tone: string; label: string; value: number; unit: string }) {
  return (
    <div className={`rounded-[20px] ${tone} px-1 py-2.5`}>
      <p className="text-sm font-extrabold text-ink/70">{label}</p>
      <p className="font-game text-3xl font-bold leading-tight">
        {value}
        <span className="text-sm">{unit}</span>
      </p>
    </div>
  );
}

function NextStop({ at, bonus, done }: { at: number; bonus: { gap: number; amount: number; at: number }; done: number }) {
  const gap = at - done;
  return (
    <div className="flex items-center gap-3 rounded-[24px] bg-white px-4 py-3 shadow-[var(--shadow-soft)] ring-3 ring-gold">
      <span className="text-3xl" aria-hidden>
        🚩
      </span>
      <div>
        <p className="text-lg font-black">下一站：{at} 趟</p>
        <p className="text-sm font-bold text-ink/70">
          再 <b className="text-fire-dark">{gap}</b> 趟到站
          {bonus.at === at ? `，拿 🎁 ${money(bonus.amount)} 新手獎勵` : `・再 ${bonus.gap} 趟拿 🎁 ${money(bonus.amount)}`}
        </p>
      </div>
    </div>
  );
}

// 🎁 我的新手獎金（2026/11/25）：兩重都寫「還差幾趟」；金額以 Uber App 為準
function BonusCard({ done, target, days }: { done: number; target: number; days: number }) {
  const next = nextNoviceBonus(done);
  const tiers = NOVICE_BONUS.map((b) => ({ at: b.trips === 80 ? target : b.trips, amount: b.amount }));
  const pct = Math.min(100, (done / target) * 100);
  const refGap = Math.max(0, target - done);
  return (
    <Card className="ring-3 ring-gold">
      <CardTitle icon="🎁">我的新手獎金</CardTitle>

      <div className="flex items-baseline justify-between gap-2">
        <p className="font-black">第二重・新手獎勵</p>
        <p className="font-game font-bold text-fire-dark">
          {Math.min(done, target)} / {target}
        </p>
      </div>
      <p className="text-xs font-bold text-ink/60">Uber 直接發給你，註冊日起 {days} 天內</p>
      <div className="relative mx-3 mb-7 mt-4">
        <div className="h-3 rounded-full bg-ink/10" />
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-gold to-fire" style={{ width: `${pct}%` }} />
        {tiers.map((t) => {
          const got = done >= t.at;
          return (
            <div key={t.at} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(t.at / target) * 100}%` }}>
              <span className={`flex size-7 items-center justify-center rounded-full text-sm ring-3 ring-white ${got ? "bg-[#2FA05A] text-white" : "bg-cream"}`}>{got ? "✓" : "🎁"}</span>
              <span className={`absolute ${t.at === tiers[0].at ? "left-0" : t.at === target ? "right-0" : "left-1/2 -translate-x-1/2"} top-8 whitespace-nowrap text-xs font-black ${got ? "text-[#1F7A43]" : "text-ink/70"}`}>
                {t.at} 趟 {money(t.amount)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="rounded-2xl bg-peach px-3 py-2.5 text-center text-lg font-black">
        {next ? (
          <>
            再 <b className="font-game text-2xl text-fire-dark">{next.gap}</b> 趟拿 {money(next.amount)} 🎉
          </>
        ) : (
          "🎉 三段新手獎勵都達標了！"
        )}
      </p>

      <hr className="my-4 border-dashed border-ink/15" />

      <div className="flex items-baseline justify-between gap-2">
        <p className="font-black">第一重・推薦獎金</p>
        <p className="font-game font-bold text-[#2B7BC8]">
          {Math.min(done, target)} / {target}
        </p>
      </div>
      <p className="text-xs font-bold text-ink/60">跑滿 {target} 趟，關懷長全額轉給你</p>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-ink/10">
        <div className="h-full rounded-full bg-gradient-to-r from-[#8CC8F0] to-[#3F8FDB]" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="font-extrabold">{refGap ? `還差 ${refGap} 趟` : "🎉 已達標！"}</p>
        <p className="font-game text-2xl font-bold text-[#2B7BC8]">
          {money(REFERRAL_BONUS.min)}–{money(REFERRAL_BONUS.max).slice(1)}
        </p>
      </div>
      <p className="mt-3 text-center text-xs font-bold text-ink/50">獎金資格與金額以 Uber App 為準</p>
    </Card>
  );
}
