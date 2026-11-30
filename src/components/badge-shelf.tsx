// 預覽分支 b-badges（2026/11/25）
import type { Badge } from "@/lib/badges";
import { BadgeArtSvg } from "./badge-art";

// 🏅 我的徽章（2026/11/25）：一套一排，拿到的彩色＋小星星，還沒拿到的灰色＋鎖頭＋「還差 N 趟」
export function BadgeShelf({ sections }: { sections: { title: string; note?: string; badges: Badge[] }[] }) {
  return (
    <div className="space-y-5">
      {sections.map((s) => {
        const got = s.badges.filter((b) => b.earned).length;
        return (
          <section key={s.title}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="font-black">{s.title}</h3>
              <span className="shrink-0 text-sm font-extrabold text-ink/60">
                {got}／{s.badges.length}
              </span>
            </div>
            {s.note && <p className="-mt-1 mb-2 text-xs font-bold text-ink/55">{s.note}</p>}
            {/* 6 枚（外送王累計）一律每排 3 個（3＋3，2026/11/25 使用者要求）；5 枚的新手里程碑寬螢幕一排 5 個 */}
            <ul className={`mx-auto grid gap-x-2 gap-y-3 ${s.badges.length === 5 ? "grid-cols-3 sm:grid-cols-5" : "max-w-md grid-cols-3"}`}>
              {s.badges.map((b) => (
                <BadgeCell key={b.id} b={b} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function BadgeCell({ b, size = "size-[76px]" }: { b: Badge; size?: string }) {
  return (
    <li className="flex flex-col items-center text-center" aria-label={`${b.title}・${b.sub}・${b.earned ? "已解鎖" : "未解鎖"}`}>
      <span className="relative">
        <BadgeArtSvg art={b.art} earned={b.earned} className={`${size} ${b.earned ? "drop-shadow-[0_4px_6px_rgb(238_106_42/0.25)]" : ""}`} />
        {b.times != null && b.times > 1 && <span className="absolute -right-1 top-0 rounded-full bg-fire px-1.5 font-game text-xs font-bold text-white">×{b.times}</span>}
      </span>
      <span className={`mt-1 text-sm font-black leading-tight ${b.earned ? "" : "text-ink/45"}`}>{b.title}</span>
      <span className={`text-xs font-bold leading-tight ${b.earned ? "text-ink/65" : "text-ink/40"}`}>{b.earned || b.gap == null ? b.sub : `還差 ${b.gap.toLocaleString("en-US")} 趟`}</span>
    </li>
  );
}
