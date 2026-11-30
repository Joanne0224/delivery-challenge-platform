"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CIRCLED, embedUrl, INTRO_ID, type Tutorial } from "@/lib/tutorials";
import { useRiderFab } from "@/lib/use-rider-fab";
import { RiderIcon } from "./rider-icon";

// 浮動 ❓ 教學影片（2026/11/22；依身分顯示、亮框）
// - 每頁右下角一顆黃色「問號小騎士」圓鈕，手機上停在 📢 正上方；輕輕彈跳，打開頁面 5 秒後慢慢騎一趟就停著（見 src/lib/use-rider-fab.ts）
// - 點了先「亮框」標出這一頁有教學的地方（頁面上標 data-help-video="spot"），點亮框直接播；
//   這一頁沒有可標的地方，就直接打開清單，最上面是「這一頁的教學」
// - 影片依身分顯示（清單在 src/lib/tutorials.ts，以後加影片只改那個檔）；還沒有 YouTube ID 的藏起來，這一頁沒有可以播的就不出現 ❓
// - 影片用 YouTube 嵌入（youtube.com/embed），不經過 Vercel、Supabase，不吃免費額度
// - 學員第一次在這支手機打開首頁，提示看一次整體介紹；記在手機（localStorage），不寫資料庫

type Spot = { key: string; rect: { x: number; y: number; w: number; h: number }; ids: string[] };
const PAD = 6; // 亮框比那一塊大一圈

// 頁面上標了 data-help-video 的區塊 → 對到哪幾支影片
function findSpots(videos: Tutorial[]): Spot[] {
  const out: Spot[] = [];
  document.querySelectorAll<HTMLElement>("[data-help-video]").forEach((el) => {
    const want = (el.dataset.helpVideo ?? "").split(",");
    const ids = videos.filter((v) => v.spot && want.includes(v.spot)).map((v) => v.id);
    if (!ids.length) return;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || getComputedStyle(el).visibility === "hidden") return; // 藏起來的不標
    out.push({ key: String(out.length), rect: { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 }, ids });
  });
  return out;
}

const pageOf = (path: string, v: Tutorial) => v.pages.some((p) => p === "*" || path === p || (p !== "/" && path.startsWith(p + "/")));
const INTRO_SEEN = "dk_intro_seen_v1:";

function introSeen(id: string) {
  try {
    return localStorage.getItem(INTRO_SEEN + id) === "1";
  } catch {
    return true; // 手機不給存就不提示，免得每次都跳
  }
}

export function HelpBubble({ videos, withAnn, introFor }: { videos: Tutorial[]; withAnn: boolean; introFor: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [choose, setChoose] = useState<Tutorial[] | null>(null);
  const [playing, setPlaying] = useState<Tutorial | null>(null);
  const [askIntro, setAskIntro] = useState(false);
  const rider = useRiderFab();
  // 亮框只標這一頁的教學（別頁的影片不能在這裡亮框，例：組員頁不亮公告）
  const hereRef = useRef<Tutorial[]>([]);
  hereRef.current = videos.filter((v) => pageOf(pathname, v));
  const intro = videos.find((v) => v.id === INTRO_ID) ?? null;

  // 第一次打開首頁：等公告、補發徽章慶祝、慶祝卡都關了才提示（一次只跳一個視窗，2026/11/25）；看學員預覽時不提示
  useEffect(() => {
    if (!introFor || !intro || pathname !== "/me" || introSeen(introFor)) return;
    const timer = setInterval(() => {
      if (document.querySelector("[data-view-as]")) return clearInterval(timer);
      if (document.querySelector('[role="dialog"],[role="alertdialog"]') || document.documentElement.dataset.badgePending) return;
      clearInterval(timer);
      setAskIntro(true);
    }, 500);
    return () => clearInterval(timer);
  }, [introFor, intro, pathname]);

  const answerIntro = (watch: boolean) => {
    setAskIntro(false);
    try {
      if (introFor) localStorage.setItem(INTRO_SEEN + introFor, "1");
    } catch {}
    if (watch) setPlaying(intro);
  };

  const byId = (ids: string[]) => ids.map((id) => videos.find((v) => v.id === id)).filter((v): v is Tutorial => !!v);
  const here = videos.filter((v) => pageOf(pathname, v));
  const others = videos.filter((v) => !pageOf(pathname, v));
  const groups = here.length ? [{ label: "這一頁的教學", items: here }, { label: "其他教學", items: others }] : [{ label: "", items: videos }];

  const closeAll = () => {
    setPlaying(null);
    setChoose(null);
    setSpots(null);
    setOpen(false);
  };
  const pickSpot = (s: Spot) => {
    const vs = byId(s.ids);
    if (vs.length === 1) setPlaying(vs[0]);
    else setChoose(vs);
  };

  // 換頁就收起來
  useEffect(() => {
    setSpots(null);
    setChoose(null);
    setOpen(false);
  }, [pathname]);

  // 亮框模式：捲動、轉向時亮框跟著移動
  useEffect(() => {
    if (!spots) return;
    let raf = 0;
    const refresh = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSpots(findSpots(hereRef.current)));
    };
    window.addEventListener("scroll", refresh, true);
    window.addEventListener("resize", refresh);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", refresh, true);
      window.removeEventListener("resize", refresh);
    };
  }, [spots !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc：播放中先回清單，再按一次才關
  useEffect(() => {
    if (!open && !spots && !playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (playing) setPlaying(null);
      else if (choose) setChoose(null);
      else closeAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // 這一頁連一支可以播的教學都沒有，就不出現 ❓（videos 只含已經填了 YouTube ID 的；2026/11/22 使用者定）
  if (!here.length) return null;

  rider.tap.current = () => {
    if (open || spots) return closeAll();
    let s = findSpots(here);
    // 亮框都在畫面外（例如還在頁首）：先把第一個捲進畫面，不然只看到整片變暗
    const vh = window.innerHeight;
    if (s.length && !s.some((sp) => sp.rect.y + sp.rect.h > 0 && sp.rect.y < vh - 90)) {
      window.scrollBy({ top: s[0].rect.y - 90, behavior: "instant" as ScrollBehavior });
      s = findSpots(here);
    }
    if (s.length) setSpots(s);
    else setOpen(true);
  };

  return (
    <>
      <button
        ref={rider.ref}
        type="button"
        aria-label="操作教學影片"
        aria-expanded={open}
        data-ann-beside={withAnn ? "" : undefined}
        onClick={() => {
          if (!rider.skipClick()) rider.tap.current();
        }}
        aria-hidden={rider.hidden || undefined}
        tabIndex={rider.hidden ? -1 : undefined}
        data-fab
        className={`help-fab fixed z-30 size-13 rounded-full shadow-[0_10px_24px_-8px_rgb(233_174_43/0.85)] transition-[opacity,filter] duration-300 ease-out motion-reduce:transition-none active:brightness-90 ${rider.hidden ? "pointer-events-none opacity-0" : ""}`}
      >
        <span className="rider-bounce block size-full">
          <RiderIcon question className="size-full" />
        </span>
      </button>

      {/* 清單 */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="操作教學影片">
          <div className="absolute inset-0 bg-ink/35" onClick={() => setOpen(false)} />
          <div className="animate-rise relative m-3 flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-bg shadow-2xl">
            <div className="flex items-center gap-3 bg-white px-5 py-4">
              <RiderIcon className="size-12 shrink-0" />
              <div className="flex-1">
                <h2 className="text-lg font-black">操作教學</h2>
                <p className="text-sm font-bold text-ink/55">點一支影片，看手機上怎麼操作</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full text-2xl text-ink/50 hover:bg-ink/5" aria-label="關閉">
                ×
              </button>
            </div>
            <div className="overflow-y-auto px-4 pb-4">
              {groups
                .filter((g) => g.items.length)
                .map((g) => (
                  <section key={g.label || "all"} className="pt-4">
                    {g.label && <h3 className="mb-2 text-sm font-black text-ink/60">{g.label}</h3>}
                    <ul className="space-y-2">
                      {g.items.map((v) => (
                        <li key={v.id}>
                          <VideoCard v={v} onPlay={() => setPlaying(v)} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 亮框模式：畫面變暗，有教學的地方框起來，點亮框就播；下方「顯示全部影片」「結束」 */}
      {spots && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="點亮起來的地方看教學">
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <mask id="help-spot-mask">
                <rect width="100%" height="100%" fill="white" />
                {spots.map((sp) => (
                  <rect key={sp.key} x={sp.rect.x} y={sp.rect.y} width={sp.rect.w} height={sp.rect.h} rx={30} fill="black" />
                ))}
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="rgb(38 55 70 / 0.55)" mask="url(#help-spot-mask)" />
          </svg>
          <div className="absolute inset-0" onClick={() => setSpots(null)} />
          {spots.map((sp) => {
            const vs = byId(sp.ids);
            return (
              <button
                key={sp.key}
                type="button"
                onClick={() => pickSpot(sp)}
                aria-label={`看教學：${vs.map((v) => v.title).join("、")}`}
                className="help-spot absolute rounded-[30px] ring-4 ring-gold"
                style={{ left: sp.rect.x, top: sp.rect.y, width: sp.rect.w, height: sp.rect.h }}
              >
                <span className="absolute -top-3.5 right-4 flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-sm font-black text-ink shadow ring-2 ring-white">
                  ▶ 看教學{vs.length === 1 ? ` ${CIRCLED[vs[0].no] ?? ""}` : `（${vs.length}）`}
                </span>
              </button>
            );
          })}
          <div className="absolute inset-x-0 bottom-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex w-full max-w-md items-center gap-2 rounded-3xl bg-white p-2 pl-4 shadow-2xl">
              <span className="flex-1 text-sm font-black leading-tight">點亮框看教學</span>
              <button
                type="button"
                onClick={() => {
                  setSpots(null);
                  setOpen(true);
                }}
                className="min-h-11 rounded-2xl bg-gold px-3 text-sm font-black text-ink"
              >
                顯示全部影片
              </button>
              <button type="button" onClick={() => setSpots(null)} className="min-h-11 rounded-2xl px-3 text-sm font-bold text-ink/65 ring-1 ring-ink/15">
                結束
              </button>
            </div>
          </div>
          {choose && (
            <div className="absolute inset-0 flex items-end justify-center bg-ink/30 sm:items-center" onClick={() => setChoose(null)}>
              <div className="m-3 w-full max-w-md space-y-2 rounded-[28px] bg-bg p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <p className="px-1 font-black">這裡有 {choose.length} 支教學</p>
                {choose.map((v) => (
                  <VideoCard key={v.id} v={v} onPlay={() => setPlaying(v)} />
                ))}
                <button type="button" onClick={() => setChoose(null)} className="block min-h-11 w-full text-center text-sm font-bold text-ink/55 underline">
                  不看了
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 播放：黑底，上面一條按鈕列，影片照 9:16 放在下面剩下的空間，不切掉、不超出畫面 */}
      {playing && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          role="dialog"
          aria-modal="true"
          aria-label={playing.title}
        >
          <div className="flex h-15 shrink-0 items-center justify-between gap-2 px-3">
            <button type="button" onClick={() => setPlaying(null)} className="min-h-11 shrink-0 rounded-full bg-white/15 px-4 text-sm font-bold text-white ring-1 ring-white/25">
              ‹ 返回
            </button>
            {intro && playing.id !== INTRO_ID && (
              <button type="button" onClick={() => setPlaying(intro)} className="min-h-11 min-w-0 rounded-full bg-gold px-3 text-sm font-black text-ink">
                ▶ 先看整體介紹
              </button>
            )}
            <button type="button" onClick={closeAll} aria-label="關閉" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-2xl text-white ring-1 ring-white/25">
              ×
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {playing.youtube ? (
              <div
                data-video-frame
                style={{
                  aspectRatio: "9 / 16",
                  width: "min(100vw, calc((100dvh - 3.75rem - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 9 / 16))",
                }}
              >
                <iframe
                  key={playing.id}
                  src={embedUrl(playing.youtube)}
                  title={playing.title}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
            ) : (
              <div className="px-8 text-center text-white">
                <RiderIcon className="mx-auto size-24" />
                <p className="mt-4 text-2xl font-black">🎬 錄製中</p>
                <p className="mt-2 font-bold text-white/75">
                  {CIRCLED[playing.no]} {playing.title}
                  <br />
                  影片快好了；有問題請在群組留言並 @管理員
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 第一次打開首頁：提示看整體介紹 */}
      {askIntro && intro && !playing && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center bg-ink/40 p-6">
          <div role="alertdialog" aria-modal="true" aria-labelledby="intro-title" className="animate-pop w-full max-w-sm rounded-[28px] bg-white p-6 text-center shadow-2xl">
            <RiderIcon className="mx-auto size-20" />
            <h2 id="intro-title" className="mt-2 text-xl font-black">
              第一次來嗎？
            </h2>
            <p className="mt-1 font-bold text-ink/70">先看 83 秒整體介紹，馬上知道怎麼用</p>
            <button type="button" data-fab-avoid onClick={() => answerIntro(true)} className="btn-3d mt-5 min-h-14 w-full rounded-full bg-fire px-4 text-lg font-black text-white">
              ▶ 看整體介紹
            </button>
            <button type="button" onClick={() => answerIntro(false)} className="mt-2 min-h-11 w-full rounded-full text-sm font-bold text-ink/60">
              之後再看
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function VideoCard({ v, onPlay }: { v: Tutorial; onPlay: () => void }) {
  const ready = !!v.youtube;
  return (
    <button type="button" onClick={onPlay} className="flex w-full items-center gap-3 rounded-3xl bg-white p-3 text-left shadow-[var(--shadow-soft)] transition active:scale-[0.99]">
      <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl bg-cream text-3xl" aria-hidden>
        {v.icon}
        <span className="absolute -left-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink font-game text-xs font-bold text-gold">{v.no}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-black">{v.title}</span>
        <span className="mt-0.5 block text-sm font-bold text-ink/60">{v.sub}</span>
        <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-black ${ready ? "bg-gold text-ink" : "bg-mist text-ink/60"}`}>
          {ready ? `▶ ${v.duration || "播放"}` : "🎬 錄製中"}
        </span>
      </span>
    </button>
  );
}
