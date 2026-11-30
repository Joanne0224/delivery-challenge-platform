import { redirect } from "next/navigation";
import { getRealMember } from "@/lib/session";
import { isAdmin, isStudent, teamNavLabel } from "@/lib/permissions";
import { db } from "@/lib/supabase";
import { getGroups, groupLabel } from "@/lib/data";
import { Card, Page } from "@/components/ui";
import { AppHeader } from "@/components/app-header";
import { ViewAsPicker } from "./picker";

// 👀 看學員（2026/11/23，只有管理員）：輸入名字，用那位學員的畫面瀏覽，只能看、不能改，每次查看都記進管理紀錄
export default async function ViewAsPage() {
  const me = await getRealMember();
  if (!me) redirect("/");
  if (!isAdmin(me)) redirect("/me");
  const [{ data, error }, groups] = await Promise.all([
    db().from("members").select("id, name, group_no, roles, is_test").is("left_at", null).contains("roles", ["學員"]).order("group_no", { nullsFirst: false }).order("name"),
    getGroups(),
  ]);
  if (error) throw error;
  const people = (data ?? [])
    .filter((m) => m.id !== me.id)
    .map((m) => ({ id: m.id as string, name: m.name as string, group: groupLabel(groups, m.group_no).group, test: m.is_test as boolean }));
  const mine = groupLabel(groups, me.group_no);

  return (
    <>
      <AppHeader name={me.name} group={mine.group} leader={mine.leader} team={teamNavLabel(me)} showReport={isStudent(me)} showAdmin />
      <Page>
        <h1 className="text-2xl font-black">👀 看學員</h1>
        <p className="text-sm font-bold text-ink/70">用學員的畫面瀏覽首頁和各頁，只能看、不能改。每次查看都會記進管理紀錄，最多 2 小時自動結束。</p>
        <Card>
          <ViewAsPicker people={people} />
        </Card>
      </Page>
    </>
  );
}
