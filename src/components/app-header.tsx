import Link from "next/link";
import { LogoutButton } from "./logout-button";
import { QLogo } from "./q-icons";

export type NavKey = "report" | "leaderboard" | "team" | "alerts" | "admin" | "viewas";

// 頁首（2026/11/23 改版）：一條細的＝外送王小標誌＋名字・組別＋右上角登出；其他頁左上角「‹ 首頁」。
// 學員的導覽改成首頁的卡牌選單。沒有「學員」身分的人沒有首頁卡牌，所以保留一排小導覽。
export function AppHeader({
  name,
  group,
  active,
  showReport = true,
  showAdmin = false,
  showNav = true,
  team = null,
}: {
  name: string;
  group: string;
  leader?: string | null;
  active?: NavKey;
  showReport?: boolean;
  showAdmin?: boolean;
  showNav?: boolean;
  team?: string | null; // 「我的組員」或「各組」（teamNavLabel）；null＝不顯示
}) {
  const isHome = active === "report";
  const links: { key: NavKey; href: string; label: string }[] = [{ key: "leaderboard", href: "/leaderboard", label: "排行榜" }];
  if (team) links.push({ key: "team", href: "/team", label: team });
  if (team === "各組") links.push({ key: "alerts", href: "/alerts", label: "異常清單" });
  if (showAdmin) {
    links.push({ key: "admin", href: "/admin", label: "管理" });
    links.push({ key: "viewas", href: "/view-as", label: "看學員" });
  }

  return (
    <header className="dawn mb-4 px-4 py-2 text-white shadow-[var(--shadow-soft)]">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {showNav && showReport && !isHome ? (
            <Link prefetch={false} href="/me" className="flex min-h-11 shrink-0 items-center rounded-full bg-white px-3.5 text-sm font-black text-fire-dark">
              ‹ 首頁
            </Link>
          ) : (
            <QLogo className="size-10 shrink-0" />
          )}
          <p className="title-glow truncate text-base font-black">
            {isHome || !showNav ? "外送王・" : ""}
            {name}・{group}
          </p>
        </div>
        <LogoutButton />
      </div>
      {showNav && !showReport && (
        <nav className="mt-1 flex flex-wrap gap-2 pb-1">
          {links.map((l) => (
            <Link
              prefetch={false}
              key={l.key}
              href={l.href}
              aria-current={active === l.key ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full px-4 text-sm font-extrabold text-ink ${active === l.key ? "bg-white" : "bg-white/55"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
