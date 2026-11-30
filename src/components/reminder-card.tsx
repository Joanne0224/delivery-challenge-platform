import { Card } from "@/components/ui";
import { ReminderCopy } from "./reminder-copy";
import { getGroups } from "@/lib/data";
import { getActiveSettings } from "@/lib/test-mode";
import { loadTeam, type TeamMember } from "@/lib/team";
import { buildReminders } from "@/lib/reminder-list";
import { deadlineParts, editDeadline, taipeiToday, uberWeekDays } from "@/lib/uber-time";

// 📋 複製提醒名單卡（2026/11/25）：管理頁（管理員）、全體總覽（管理員、大隊長）。
// 全體總覽已經讀過組員資料就直接傳進來；管理頁再讀一次（共用暫存 60 秒，不會多查資料庫）
export async function ReminderCard({ team }: { team?: TeamMember[] }) {
  const now = new Date();
  const [settings, groups] = await Promise.all([getActiveSettings(), getGroups()]);
  const list = team ?? (await loadTeam(groups.map((g) => g.no), true, taipeiToday(now)));
  const week = uberWeekDays(now, settings).map((d) => d.value);
  const r = buildReminders(list, groups, week, deadlineParts(editDeadline(week[0], settings)));
  return (
    <Card>
      <h2 className="mb-3 text-lg font-extrabold">📋 複製提醒名單</h2>
      <ReminderCopy unreported={r.unreported} income={r.income} />
    </Card>
  );
}
