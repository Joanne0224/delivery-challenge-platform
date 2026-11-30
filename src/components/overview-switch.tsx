import Link from "next/link";

// 管理員、大隊長首頁最上面的「我的回報｜全體總覽」切換（2026/11/25）
export function OverviewSwitch({ active }: { active: "me" | "all" }) {
  const cls = (on: boolean) => `flex min-h-11 flex-1 items-center justify-center rounded-full px-4 text-base font-black transition ${on ? "bg-fire text-white shadow-[var(--shadow-soft)]" : "text-ink/70"}`;
  return (
    <nav aria-label="切換我的回報和全體總覽" className="flex gap-1 rounded-full bg-white p-1 shadow-[var(--shadow-soft)] lg:mx-auto lg:max-w-md">
      <Link prefetch={false} href="/me" aria-current={active === "me" ? "page" : undefined} className={cls(active === "me")}>
        🛵 我的回報
      </Link>
      <Link prefetch={false} href="/team" aria-current={active === "all" ? "page" : undefined} className={cls(active === "all")}>
        📊 全體總覽
      </Link>
    </nav>
  );
}
