import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/session";
import { can, isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { db } from "@/lib/supabase";
import { getGroups, groupLabel } from "@/lib/data";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { confirmPhoneAction } from "./actions";
import { AddMemberForm, BadgeThresholdForm, FeatureToggles, SelfRegisterToggle, TestModePanel } from "./forms";
import { kingThresholds } from "@/lib/badges";
import { AnnouncementAdmin } from "./announcements";
import { loadAllAnnouncements } from "@/lib/announcements";
import { formatDateTime } from "@/lib/uber-time";
import { ReminderCard } from "@/components/reminder-card";
import { StatusCard } from "@/components/status-card";

// 台灣時間「2026-11-22T08:00」（給 datetime-local 用）
const taipeiLocal = (t: Date) => new Date(t.getTime() + 8 * 3600_000).toISOString().slice(0, 16);
import { CLAIM_NOTE, SELF_REGISTER_NOTE } from "@/lib/texts";
import { getActiveSettings } from "@/lib/test-mode";
import { isDemoLeader, KEEP_DEMO_PHONES } from "@/lib/demo-accounts";

type Row = {
  id: string;
  name: string;
  phone: string | null;
  group_no: number | null;
  roles: string[];
  competes: boolean;
  phone_bound_at: string | null;
  phone_self_filled: boolean;
  phone_confirmed_at: string | null;
  note: string | null;
  left_at: string | null;
  is_test: boolean;
  onboarding: { member_id: string } | { member_id: string }[] | null;
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireMember();
  if (!can(me, "manage_members")) redirect("/me");
  const { q } = await searchParams;

  const [{ data, error }, groups, settings] = await Promise.all([
    db()
      .from("members")
      .select("id, name, phone, group_no, roles, competes, phone_bound_at, phone_self_filled, phone_confirmed_at, note, left_at, is_test, onboarding(member_id)")
      .order("group_no", { nullsFirst: true })
      .order("name"),
    getGroups(),
    getActiveSettings(),
  ]);
  if (error) throw error;
  // 「測試結束會清掉幾筆」：錄影用示範帳號的回報會保留，不算進去（2026/11/23）
  const keepIds = (data as Row[]).filter((r) => r.is_test && r.phone && KEEP_DEMO_PHONES.includes(r.phone)).map((r) => r.id);
  let testQuery = db().from("reports").select("id", { count: "exact", head: true }).eq("is_test", true);
  if (keepIds.length) testQuery = testQuery.not("member_id", "in", `(${keepIds.join(",")})`);
  const { count: testReports } = await testQuery;
  const autoEnd = new Date(settings.test_auto_end_at);
  // 展示關懷長不列在管理頁名單、公告對象清單和人數裡（2026/11/23）
  const rows = (data as Row[]).filter((r) => !isDemoLeader(r));
  const announcements = await loadAllAnnouncements(rows);
  const groupName = (no: number | null) => (no == null ? "待分組" : groups.find((g) => g.no === no)?.name ?? `第${no}組`);
  const hasSetup = (r: Row) => (Array.isArray(r.onboarding) ? r.onboarding.length > 0 : !!r.onboarding);

  const pendingPhones = rows.filter((r) => r.phone_self_filled && !r.phone_confirmed_at && !r.left_at);
  const active = rows.filter((r) => !r.left_at);
  const shown = q ? rows.filter((r) => r.name.includes(q) || r.phone?.includes(q)) : rows;

  const mine = groupLabel(groups, me.group_no);

  return (
    <>
      <AppHeader name={me.name} group={mine.group} leader={mine.leader} active="admin" showReport={isStudent(me)} showAdmin team={teamNavLabel(me)} />
      <Page>
      <StatusCard
        testMode={settings.test_mode}
        selfRegister={settings.self_register_open}
        pendingConfirm={pendingPhones.length}
        notLoggedIn={active.filter((r) => !r.is_test && r.roles.includes("學員") && !r.phone_bound_at && !hasSetup(r)).length} // 跟組員頁「⚪ 還沒登入」同一套算法
        students={active.filter((r) => !r.is_test && r.roles.includes("學員")).length}
      />
      {isAdmin(me) && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">🎛️ 功能開關</h2>
          <FeatureToggles punch={!!settings.punch_enabled} extra={!!settings.extra_enabled} ready={!(await db().from("settings").select("punch_enabled, extra_enabled").single()).error} />
        </Card>
      )}
      <Card className={settings.test_mode ? "ring-3 ring-gold" : ""}>
        <TestModePanel
          on={settings.test_mode}
          startedLabel={settings.test_started_at ? formatDateTime(new Date(settings.test_started_at)) : null}
          autoEndLabel={formatDateTime(autoEnd)}
          testReports={testReports ?? 0}
          canStart={new Date() < autoEnd}
        />
      </Card>

      <ReminderCard />

      <Card>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">🏅 徽章門檻（外送王累計）</h2>
        <BadgeThresholdForm values={kingThresholds(settings.king_badge_thresholds)} />
      </Card>

      <Card>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">📢 公告</h2>
        <AnnouncementAdmin
          people={rows.filter((r) => !r.left_at).map((r) => ({ id: r.id, name: r.name, group: groupName(r.group_no), test: r.is_test }))}
          groups={groups.map((g) => ({ no: g.no, name: g.name }))}
          nowLocal={taipeiLocal(new Date())}
          list={announcements.map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            linkUrl: a.linkUrl,
            linkLabel: a.linkLabel,
            pinned: a.pinned,
            important: a.important,
            status: a.status,
            publishAt: a.publishAt,
            publishLabel: formatDateTime(new Date(a.publishAt)),
            publishLocal: taipeiLocal(new Date(a.publishAt)),
            images: a.images,
            readCount: a.readCount,
            targetCount: a.targetCount,
            unread: a.unread,
            audience: a.audience,
            audienceText: a.audienceText,
          }))}
        />
      </Card>


      <Card>
        <h2 className="mb-1 flex items-center gap-2 text-lg font-extrabold">💾 資料備份</h2>
        <p className="mb-3 text-sm text-ink/65">每週一凌晨自動備份到你的 Google 雲端（名單、回報、工時、設定、公告）。要現在就留一份，按下面的按鈕。</p>
        <a href="/admin/backup" className="flex min-h-12 w-full items-center justify-center rounded-full bg-fire px-5 text-lg font-extrabold text-white shadow-[var(--shadow-pop)]">
          ⬇️ 立即下載備份
        </a>
      </Card>

      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="名單" value={active.length} />
          <Stat label="已登入" value={active.filter((r) => r.phone_bound_at).length} />
          <Stat label="已完成設定" value={active.filter(hasSetup).length} />
        </div>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">待確認：補填電話、補全名、自行註冊（{pendingPhones.length}）</h2>
        {pendingPhones.length === 0 ? (
          <p className="text-ink/55">目前沒有要確認的。</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {pendingPhones.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <span className="flex-1">
                  <Link prefetch={false} href={`/admin/m/${r.id}`} className="font-medium underline">
                    {r.name}
                  </Link>
                  <span className="block text-sm text-ink/60 tabular-nums">
                    {r.note === SELF_REGISTER_NOTE ? "自行註冊" : r.note === CLAIM_NOTE ? "自行補全名" : "補填電話"}・{groupName(r.group_no)}・{r.phone}
                  </span>
                </span>
                <form action={confirmPhoneAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="min-h-11 rounded-full bg-fire px-4 text-sm font-extrabold text-white">是本人</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink/50">
          不是本人的話，點名字進去「重設手機」；自行註冊的人確認後記得點進去分組，不是學員的就「標記退出」。
        </p>
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">名單</h2>
          <form className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="搜尋姓名或手機" className="w-36 rounded-lg border border-black/15 px-2 py-1 text-sm" />
          </form>
        </div>
        <ul className="divide-y divide-black/5">
          {shown.map((r) => (
            <li key={r.id} className={`py-2 ${r.left_at ? "opacity-45" : ""}`}>
              <Link prefetch={false} href={`/admin/m/${r.id}`} className="flex items-center gap-2">
                <span className="flex-1">
                  <span className="font-medium">{r.name}</span>
                  {r.roles.filter((x) => x !== "學員").map((x) => (
                    <span key={x} className="ml-1 rounded bg-mist px-1.5 text-xs text-ink">
                      {x}
                    </span>
                  ))}
                  {r.is_test && <span className="ml-1 rounded-full bg-bg px-1.5 text-xs">測試</span>}
                  {r.note && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-900">{r.note}</span>}
                  {!r.competes && !r.left_at && <span className="ml-1 rounded-full bg-bg px-1.5 text-xs">不參加排名</span>}
                  <span className="block text-xs text-ink/55 tabular-nums">
                    {groupName(r.group_no)}・{r.phone ?? "沒有手機"}
                    {r.left_at ? "・已退出" : ""}
                  </span>
                </span>
                <span className="text-xs text-ink/55">
                  {r.phone_bound_at ? "已登入" : "未登入"}
                  {r.roles.includes("學員") && (hasSetup(r) ? "・已設定" : "・未設定")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <SelfRegisterToggle open={settings.self_register_open} />
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer text-lg font-bold">＋ 新增一位學員</summary>
          <div className="mt-3">
            <AddMemberForm groups={groups.map((g) => ({ no: g.no, name: g.name }))} />
          </div>
        </details>
      </Card>

      </Page>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-bg py-3">
      <p className="text-xs text-ink/55">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
