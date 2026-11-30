import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/session";
import { can, teamNavLabel } from "@/lib/permissions";
import { db } from "@/lib/supabase";
import { getGroups, groupLabel } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/uber-time";
import Link from "next/link";
import { Card, InfoRow, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { isStudent } from "@/lib/permissions";
import { CompetesToggle, EditMemberForm, LeftForm, ResetPhoneForm } from "../../forms";

export default async function MemberAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  if (!can(me, "manage_members")) redirect("/me");
  const { id } = await params;

  const [{ data: m }, { data: ob }, { data: reports }, { data: logs }, groups] = await Promise.all([
    db().from("members").select("*").eq("id", id).maybeSingle(),
    db().from("onboarding").select("*").eq("member_id", id).maybeSingle(),
    db().from("reports").select("report_date, slot, trips").eq("member_id", id).order("report_date", { ascending: false }).limit(30),
    db().from("admin_log").select("action, actor_name, reason, created_at").eq("target_id", id).order("created_at", { ascending: false }).limit(20),
    getGroups(),
  ]);
  if (!m) notFound();
  const groupOpts = groups.map((g) => ({ no: g.no, name: g.name }));
  const total = (reports ?? []).reduce((s, r) => s + r.trips, 0);

  return (
    <>
      <AppHeader name={me.name} group={groupLabel(groups, me.group_no).group} active="admin" showReport={isStudent(me)} showAdmin team={teamNavLabel(me)} />
      <Page>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{m.name}</h1>
        <Link prefetch={false} href="/admin" className="flex min-h-11 items-center rounded-full bg-white px-4 font-bold shadow-[var(--shadow-soft)]">← 回名單</Link>
      </div>

      {m.note && <p className="rounded-xl bg-amber-50 px-4 py-2 text-amber-900">📝 {m.note}</p>}

      <Card>
        <InfoRow label="手機" value={m.phone} />
        {m.phone_alt && <InfoRow label="另一支手機" value={m.phone_alt} />}
        <InfoRow label="第一次登入" value={m.phone_bound_at ? formatDateTime(new Date(m.phone_bound_at)) : "還沒登入"} />
        {m.phone_self_filled && (
          <InfoRow label="首次補填電話" value={m.phone_confirmed_at ? `${m.phone_confirmed_by} 已確認` : "待確認"} />
        )}
        {m.left_at && <InfoRow label="已退出" value={`${formatDateTime(new Date(m.left_at))}（${m.left_reason ?? ""}）`} />}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">新手設定</h2>
        {!ob ? (
          <p className="text-ink/55">還沒填首次設定。</p>
        ) : ob.prior_uber ? (
          <p>之前註冊過 Uber（不追蹤新手 80 趟）</p>
        ) : (
          <>
            <InfoRow label="Uber 註冊日" value={ob.registered_on ? formatDate(ob.registered_on) : "還沒註冊"} />
            <InfoRow label="起始趟數" value={ob.start_trips != null ? `${ob.start_trips} 趟（到 ${formatDate(ob.start_as_of)}）` : null} />
          </>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">最近的回報（近 30 筆共 {total} 趟）</h2>
        {!reports?.length ? (
          <p className="text-ink/55">還沒有回報。</p>
        ) : (
          <ul className="text-sm">
            {reports.map((r) => (
              <li key={r.report_date + r.slot} className="flex gap-3 py-0.5 tabular-nums">
                <span className="w-24">{formatDate(r.report_date)}</span>
                <span className="w-16">{r.slot === "非餐期" ? "其他時間" : r.slot}</span>
                <span className="font-semibold">{r.trips} 趟</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CompetesToggle id={m.id} competes={m.competes} />
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-bold">姓名、組別與身分</h2>
        <EditMemberForm m={{ id: m.id, name: m.name, note: m.note, group_no: m.group_no, roles: m.roles, aliases: m.aliases }} groups={groupOpts} />
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-bold">重設手機</h2>
        <p className="mb-3 text-sm text-ink/60">綁錯手機時用。重設後他目前的登入會被登出。</p>
        <ResetPhoneForm id={m.id} />
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-bold">{m.left_at ? "恢復" : "標記退出"}</h2>
        <p className="mb-3 text-sm text-ink/60">退出的人紀錄留著，不上排行榜、不能登入。</p>
        <LeftForm id={m.id} left={!!m.left_at} />
      </Card>

      {!!logs?.length && (
        <Card>
          <h2 className="mb-2 text-lg font-bold">管理紀錄</h2>
          <ul className="space-y-1 text-sm">
            {logs.map((l, i) => (
              <li key={i}>
                {formatDateTime(new Date(l.created_at))} {l.actor_name}：{l.action}
                {l.reason ? `（${l.reason}）` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}
      </Page>
    </>
  );
}
