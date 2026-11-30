import { requireMember } from "@/lib/session";
import { isAdmin, teamNavLabel } from "@/lib/permissions";
import { getGroups, getOnboarding, groupLabel } from "@/lib/data";
import { addDays, formatDate, taipeiToday } from "@/lib/uber-time";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import SetupForm from "./setup-form";

// 首次設定（第一次登入）／我的設定（之後自己改）
export default async function SetupPage() {
  const me = await requireMember();
  const [onboarding, groups] = await Promise.all([getOnboarding(me.id), getGroups()]);
  const { group, leader } = groupLabel(groups, me.group_no);
  const today = taipeiToday(new Date());
  const yesterday = addDays(today, -1);

  const mode = !onboarding
    ? me.prior_uber_hint ? "prior" : "novice"
    : onboarding.prior_uber ? "prior" : onboarding.registered_on ? "novice" : "unregistered";
  // 選「我是新手」時起始趟數算到哪天（本來就是新手的沿用，見 actions.ts）
  const asOf = mode === "novice" && onboarding?.registered_on && onboarding.start_as_of ? onboarding.start_as_of : yesterday;

  return (
    <>
      {/* 第一次設定完之前不顯示導覽，避免還沒設定就跑去別頁 */}
      <AppHeader name={me.name} group={group} leader={leader} showNav={!!onboarding} showAdmin={isAdmin(me)} team={teamNavLabel(me)} />
      <Page>
        <Card className="bg-mist">
          <p className="text-2xl font-black">{onboarding ? "⚙️ 我的設定" : `👋 歡迎 ${me.name}！`}</p>
          <p className="mt-1 text-ink/70">
            {onboarding
              ? "狀態有變就在這裡改，改完首頁的新手 80 趟會立刻跟著變。"
              : "第一次使用先選一下你的狀態，之後可以在「我的設定」改。組別和外送關懷長已從報名表帶入，不對的話請在群組留言並 @管理員。"}
          </p>
        </Card>
        <SetupForm
          today={today}
          noviceAsOfLabel={`${formatDate(asOf)}${asOf === yesterday ? " 昨天" : ""}`}
          isEdit={!!onboarding}
          defaults={{ mode, registeredOn: onboarding?.registered_on ?? null, startTrips: onboarding?.start_trips ?? null }}
        />
      </Page>
    </>
  );
}
