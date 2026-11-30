// 📋 複製提醒名單（2026/11/25）：管理頁、全體總覽按一下，複製成可以直接貼到 LINE 的文字。
// 只用全名、不放電話；示範帳號、退出的人不列（loadTeam 已排除）；依組別排列，沒有人的組不寫。
import { dateParts } from "./uber-time";

export type ReminderKind = "unreported" | "income";
export type ReminderPerson = { name: string; group_no: number | null; zero?: boolean }; // zero：收入填了 0
export type ReminderGroup = { no: number; name: string };

const md = (d: string) => dateParts(d).md;

// weekStart：這個 Uber 週的週一；deadline：{ date: "11/30（一）", time: "中午 12:00" }
export function reminderText(kind: ReminderKind, people: ReminderPerson[], groups: ReminderGroup[], weekStart: string, weekEnd: string, deadline: { date: string; time: string }): string {
  const range = `${md(weekStart)}～${md(weekEnd)}`;
  // 名單裡有人收入填 0（可能真的沒接到單）時，改成「收入確認」的說法（2026/11/25 使用者定）
  const anyZero = people.some((p) => p.zero);
  const head =
    kind === "unreported"
      ? `📣 週末提醒｜這週（${range}）還沒回報的夥伴`
      : anyZero
        ? `💰 收入確認｜這週（${range}）有外送時間、外送收入是 0 或還沒填的夥伴`
        : `💰 收入提醒｜這週（${range}）有外送時間、外送收入還沒填的夥伴`;
  const lines = groupLines(people, groups);
  if (!lines.length) return kind === "unreported" ? `🎉 這週（${range}）大家都回報了！` : `🎉 這週（${range}）大家的外送收入都填了！`;
  const tail =
    kind === "unreported"
      ? "跑了幾趟、外送多久，記得回報＋填工作卡喔！"
      : anyZero
        ? "請確認工作卡的外送收入（照抄 Uber App）；真的沒接到單、已經填 0 的就不用改！"
        : "請到工作卡補上外送收入（照抄 Uber App），沒收入的填 0 就好！";
  return [head, ...lines, tail, `⏰ 可以補到 ${deadline.date}${deadline.time} 🛵`].join("\n");
}

export function groupLines(people: ReminderPerson[], groups: ReminderGroup[]): string[] {
  const order = [...groups].sort((a, b) => a.no - b.no);
  const out: string[] = [];
  for (const g of order) {
    const names = people.filter((p) => p.group_no === g.no).map((p) => p.name);
    if (names.length) out.push(`${g.name}：${names.join("、")}`);
  }
  const none = people.filter((p) => p.group_no == null || !groups.some((g) => g.no === p.group_no)).map((p) => p.name);
  if (none.length) out.push(`待分組：${none.join("、")}`);
  return out;
}

// 伺服器用：從組員資料算出兩種提醒文字（只列學員）
export function buildReminders(
  team: { name: string; group_no: number | null; isStudent: boolean; weekReported: boolean; zeroIncomeDays: string[]; incomeZeroFilled: boolean }[],
  groups: ReminderGroup[],
  week: string[],
  deadline: { date: string; time: string },
): { unreported: { text: string; count: number }; income: { text: string; count: number } } {
  const students = team.filter((m) => m.isStudent);
  const notYet = students.filter((m) => !m.weekReported);
  const noIncome = students.filter((m) => m.zeroIncomeDays.length > 0).map((m) => ({ ...m, zero: m.incomeZeroFilled }));
  return {
    unreported: { text: reminderText("unreported", notYet, groups, week[0], week[6], deadline), count: notYet.length },
    income: { text: reminderText("income", noIncome, groups, week[0], week[6], deadline), count: noIncome.length },
  };
}
