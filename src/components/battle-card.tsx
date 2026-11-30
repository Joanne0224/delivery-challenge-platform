import { Card } from "@/components/ui";
import { CopyText } from "./copy-text";
import { battleText, type Battle } from "@/lib/battle";

// 📣 今日戰報（管理員、大隊長、關懷長，2026/11/25）：看內容＋一鍵複製貼到 LINE
export function BattleCard({ b }: { b: Battle }) {
  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold">📣 今日戰報</h2>
        <span className="text-sm font-bold text-ink/55">截至 {b.asOf}</span>
      </div>
      {b.frozen && <p className="mb-2 rounded-2xl bg-cream px-3 py-2 text-sm font-bold">🙈 蓋牌中：只顯示今天回報人數</p>}
      <CopyText text={battleText(b)} note="不含示範帳號；今日之星同分的照先回報的排；新徽章只算外送王累計和新手里程碑" />
    </Card>
  );
}

// 學員首頁的精簡卡：全體趟數、回報人數、各組今天趟數；不放個人名字、不能點（2026/11/25）
export function BattleMini({ b, myGroup }: { b: Battle; myGroup: number | null }) {
  return (
    <section className="rounded-[22px] bg-white px-4 py-3.5 shadow-[var(--shadow-soft)]" aria-label="今日戰報">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-black">📣 今日戰報</p>
        <span className="text-xs font-bold text-ink/55">截至 {b.asOf}</span>
      </div>
      <p className="mt-1 font-extrabold">
        {b.total != null && (
          <>
            全體 <b className="font-game text-2xl text-fire-dark">{b.total}</b> 趟・
          </>
        )}
        回報 <b className="font-game text-xl">{b.reported}</b>／{b.members} 人
      </p>
      {b.groups ? (
        <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm font-bold">
          {b.groups.map((g, n) => (
            <li key={g.no} className={`flex items-center justify-between rounded-xl px-2 py-1 ${g.no === myGroup ? "bg-peach text-fire-dark" : "bg-bg"}`}>
              <span>
                {n + 1}. {g.name}
              </span>
              <span className="font-game">{g.trips}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-1 text-sm font-bold text-ink/60">🙈 蓋牌中，趟數結業典禮見分曉</p>
      )}
    </section>
  );
}
