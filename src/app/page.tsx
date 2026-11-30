import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/session";
import { isStudent } from "@/lib/permissions";
import { getClaimables } from "@/lib/data";
import { getSettings } from "@/lib/settings";
import { HELP_TEXT, SLOGAN, SUBTITLE } from "@/lib/texts";
import { Page } from "@/components/ui";
import LoginForm from "./login-form";
import FindMe from "./find-me";

export default async function Home() {
  const me = await getCurrentMember().catch(() => null);
  if (me) redirect(isStudent(me) ? "/me" : "/admin");

  // 「找不到自己？」的資料：資料庫暫時連不上時不顯示這張卡，登入卡照常顯示
  const [claimables, settings] = await Promise.all([getClaimables().catch(() => []), getSettings().catch(() => null)]);

  return (
    <>
      <header className="dawn mb-5 rounded-b-[40px] px-6 pb-10 pt-10 text-center text-white shadow-[var(--shadow-soft)]">
        <p className="animate-pop text-6xl drop-shadow" aria-hidden>
          🛵
        </p>
        <h1 className="title-glow mt-3 text-4xl font-black tracking-wider">外送王</h1>
        <p className="title-glow mt-1 font-extrabold">外送陪跑團</p>
        <p className="title-glow mt-2 text-[11px] font-black tracking-[0.12em]">{SUBTITLE}</p>
        <p className="mt-4 inline-flex rounded-full bg-white/85 px-4 py-1.5 font-black tracking-wider text-ink">🔥 {SLOGAN}！</p>
      </header>
      <Page>
        <LoginForm />
        <FindMe claimables={claimables} registerOpen={!!settings?.self_register_open} />
        <p className="pt-2 text-center text-sm font-bold text-ink/50">登入有問題？{HELP_TEXT}</p>
      </Page>
    </>
  );
}
