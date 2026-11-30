"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { markAnnouncementsReadAction } from "@/app/announcement-actions";
import { useFabHide } from "@/lib/use-fab-hide";
import { QMegaphone } from "./q-icons";
import { RECENT_DAYS, splitStudentAnns } from "@/lib/ann-tabs";

export type AnnItem = {
  id: string;
  slug: string | null;
  title: string;
  body: string;
  linkUrl: string | null;
  linkLabel: string | null;
  pinned: boolean;
  important: boolean;
  date: string; // 11/20（五）
  publishedAt: string; // 發布時間（ISO），分「最新消息／消息歷史」用
  images: string[]; // 附圖網址
  read: boolean;
  tag?: string | null; // 專門發給這個人的小標籤，例「給入圍者」「給你」
};

// 其他地方要打開公告面板（例：首頁的口號小提示）：openAnnouncements("slogan")
export const OPEN_EVENT = "open-announcements";
export function openAnnouncements(slug?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { slug } }));
}

// 內文裡的網址自動變成可以點的連結
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s，。、）)]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="break-all font-bold text-ink underline decoration-fire decoration-2 underline-offset-2">
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

function AnnBody({ a }: { a: AnnItem }) {
  return (
    <>
      {a.images.length > 0 && (
        <div className="mb-3 space-y-2">
          {a.images.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" loading="lazy" className="w-full rounded-2xl bg-mist object-contain" />
          ))}
        </div>
      )}
      <p className="whitespace-pre-line leading-relaxed text-ink/85">
        <Linkified text={a.body} />
      </p>
      {a.linkUrl && (
        <a
          href={a.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-fire px-4 font-extrabold text-white shadow-[var(--shadow-pop)]"
        >
          🔗 {a.linkLabel || "打開連結"}
        </a>
      )}
    </>
  );
}

function AnnMeta({ a, hideDate }: { a: AnnItem; hideDate?: boolean }) {
  if (hideDate && !a.tag && !a.pinned && !a.important) return null;
  return (
    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink/60">
      {a.tag && <span className="rounded-full bg-peach px-2 py-0.5 font-extrabold text-fire-dark">📌 {a.tag}</span>}
      {a.pinned && <span aria-label="置頂">📌 置頂</span>}
      {a.important && <span className="rounded-full bg-gold px-2 py-0.5 text-ink">重要</span>}
      {!hideDate && <span>{a.date}</span>}
    </div>
  );
}

// 右側「📢 公告」標籤＋滑出面板（2026/11/20 使用者要求）
// 2026/11/21 改：打開首頁（/me）時有沒看過的公告就自動打開面板；每則按【我看過了 ✓】才算已讀
// （只打開面板或按關閉不算），全部看過就不再自動打開。原本「重要公告跳出一次」合併進來：自動打開時先跳到沒看過的重要公告。
// 2026/11/29 改成兩個分頁：✨ 最新消息、📂 消息歷史（規則在 src/lib/ann-tabs.ts）；分頁在手機上切，不多查資料庫
const HOME = "/me";
type Tab = "latest" | "history";

export function AnnouncementCenter({ items }: { items: AnnItem[] }) {
  const [list, setList] = useState(items);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("latest");
  const [readNow, setReadNow] = useState<Set<string>>(new Set()); // 這次打開才按看過的：關掉面板前先留在最新消息
  const [expanded, setExpanded] = useState<Set<string>>(new Set()); // 消息歷史點開的
  const pathname = usePathname();
  const listRef = useRef(list);
  listRef.current = list;
  useEffect(() => setList(items), [items]);

  // 停在首頁時才冒出來的重要公告（例：剛追進前 15 名、補發入圍者公告）：等慶祝卡關掉再跳出來（2026/11/23）
  const knownRef = useRef(new Set(items.map((a) => a.id)));
  useEffect(() => {
    const fresh = items.find((a) => a.important && !a.read && !knownRef.current.has(a.id));
    for (const a of items) knownRef.current.add(a.id);
    if (!fresh || pathname !== HOME || document.querySelector("[data-view-as]")) return;
    const timer = setInterval(() => {
      if (document.querySelector('[role="alertdialog"]')) return;
      clearInterval(timer);
      show(fresh.id);
    }, 300);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, pathname]);

  const unread = list.filter((a) => !a.read).length;
  const label = unread ? `公告，有 ${unread} 則還沒看` : "公告";

  function markRead(id: string) {
    setList((l) => l.map((a) => (a.id === id ? { ...a, read: true } : a)));
    setReadNow((s) => new Set(s).add(id));
    void markAnnouncementsReadAction([id]);
  }

  // 打開面板：指定某一則（例：口號）就切到它在的分頁，在歷史的話順便展開；沒指定就停在最新消息
  function show(id: string | null) {
    const inHistory = !!id && splitStudentAnns(listRef.current, Date.now(), readNow).history.some((a) => a.id === id);
    setTab(inHistory ? "history" : "latest");
    if (inHistory && id) setExpanded((s) => new Set(s).add(id));
    setOpen(true);
    setFocus(id);
  }
  function openPanel(slug?: string) {
    show(slug ? (list.find((a) => a.slug === slug)?.id ?? null) : null);
  }
  function closePanel() {
    setOpen(false);
    setReadNow(new Set()); // 關掉後，看過又超過 3 天的才移到消息歷史
  }

  // 每次來到首頁（登入後、重新打開網站、從別頁回來）：有沒看過的就自動打開，先跳到沒看過的重要公告
  useEffect(() => {
    // 看學員預覽時不自動打開，才不會擋住「回到我自己」
    if (pathname !== HOME || document.querySelector("[data-view-as]")) return;
    const l = listRef.current;
    const first = l.find((a) => a.important && !a.read) ?? l.find((a) => !a.read);
    if (!first) return;
    show(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    const onOpen = (e: Event) => openPanel((e as CustomEvent<{ slug?: string }>).detail?.slug);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closePanel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    if (open && focus) document.getElementById(`ann-${focus}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [open, focus, tab]);

  const { latest, history } = splitStudentAnns(list, Date.now(), readNow);

  return (
    <>
      {/* 寬螢幕：從內容框右邊長出來的書籤（貼框那側直角、往外那側圓角），固定在畫面垂直中間；左邊位置在 globals.css（跟著 --frame-w 走） */}
      <button
        type="button"
        onClick={() => openPanel()}
        aria-label={label}
        data-help-video="announcements"
        className="ann-tab fixed top-1/2 z-30 min-h-28 w-11 -translate-y-1/2 flex-col items-center justify-center gap-1.5 rounded-r-2xl bg-fire py-3 font-extrabold text-white shadow-[10px_14px_30px_-14px_rgb(38_55_70/0.4)] transition hover:bg-fire-dark"
      >
        <QMegaphone className="size-7" />
        <span className="[writing-mode:vertical-rl] tracking-[0.25em]">公告</span>
        {unread > 0 && <span className="absolute right-1.5 top-1.5 size-3 rounded-full bg-[#E53935] ring-2 ring-white" aria-hidden />}
      </button>

      {/* 窄螢幕（手機）：右下角的橘色圓形按鈕，會自動避開「送出」這類按鈕 */}
      <FabButton label={label} unread={unread} onClick={() => openPanel()} />

      {/* 滑出面板 */}
      {open && (
        <div className="fixed inset-0 z-50 bg-ink/35" onClick={closePanel}>
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="公告"
            onClick={(e) => e.stopPropagation()}
            className="animate-slide-in absolute inset-y-0 right-0 flex w-[88vw] max-w-sm flex-col bg-bg shadow-2xl"
          >
            <div className="dawn flex items-center justify-between px-5 py-4 text-white">
              <p className="title-glow text-xl font-black">📢 公告</p>
              <button type="button" onClick={closePanel} className="min-h-11 rounded-full bg-white/80 px-4 text-sm font-bold text-ink">
                關閉
              </button>
            </div>
            <div role="tablist" aria-label="公告分頁" className="grid grid-cols-2 gap-1.5 bg-white px-3 py-2 shadow-sm">
              {(
                [
                  ["latest", "✨ 最新消息", unread],
                  ["history", "📂 消息歷史", 0],
                ] as const
              ).map(([key, name, dot]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => {
                    setTab(key);
                    setFocus(null);
                  }}
                  className={`relative min-h-11 rounded-full px-2 text-sm font-extrabold transition ${tab === key ? "bg-fire text-white" : "bg-bg text-ink/75"}`}
                >
                  {name}
                  {dot > 0 && (
                    <span className={`ml-1 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-xs ${tab === key ? "bg-white text-ink" : "bg-[#E53935] text-white"}`}>{dot}</span>
                  )}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="flex-1 space-y-3 overflow-y-auto p-4">
              {tab === "latest" ? (
                latest.length === 0 ? (
                  <p className="rounded-3xl bg-white p-5 text-center text-ink/60">
                    {history.length ? `🎉 沒有新消息，看過的舊公告在「📂 消息歷史」` : "目前沒有公告"}
                  </p>
                ) : (
                  <>
                    <p className="text-center text-sm font-bold text-ink/60">{unread ? `還有 ${unread} 則沒看，看完按【我看過了 ✓】` : "🎉 全部都看過了！"}</p>
                    {latest.map((a) => (
                      <article
                        key={a.id}
                        id={`ann-${a.id}`}
                        className={`scroll-mt-4 rounded-[24px] p-4 shadow-[var(--shadow-soft)] ${a.important && !a.read ? "bg-cream" : "bg-white"} ${focus === a.id ? "ring-3 ring-fire" : ""}`}
                      >
                        <AnnMeta a={a} />
                        <h3 className="mb-2 text-lg font-black">{a.title}</h3>
                        <AnnBody a={a} />
                        {a.read ? (
                          <p className="mt-3 text-right text-xs font-bold text-ink/45">✓ 已看過</p>
                        ) : (
                          <button
                            type="button"
                            onClick={() => markRead(a.id)}
                            className="ann-read-btn mt-3 min-h-11 w-full rounded-full border-2 border-fire bg-white px-4 font-extrabold text-ink transition active:scale-[0.98]"
                          >
                            我看過了 ✓
                          </button>
                        )}
                      </article>
                    ))}
                  </>
                )
              ) : history.length === 0 ? (
                <p className="rounded-3xl bg-white p-5 text-center text-ink/60">還沒有歷史消息。看過、而且超過 {RECENT_DAYS} 天的公告會收到這裡。</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((a) => {
                    const on = expanded.has(a.id);
                    return (
                      <li key={a.id} id={`ann-${a.id}`} className={`scroll-mt-4 rounded-[20px] bg-white shadow-[var(--shadow-soft)] ${focus === a.id ? "ring-3 ring-fire" : ""}`}>
                        <button
                          type="button"
                          aria-expanded={on}
                          onClick={() =>
                            setExpanded((s) => {
                              const n = new Set(s);
                              if (!n.delete(a.id)) n.add(a.id);
                              return n;
                            })
                          }
                          className="flex min-h-14 w-full items-center gap-2 px-4 py-2.5 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-extrabold leading-snug">{a.title}</span>
                            <span className="text-xs font-bold text-ink/55">{a.date}</span>
                          </span>
                          <span className={`shrink-0 text-lg font-black text-ink/40 transition ${on ? "rotate-90" : ""}`} aria-hidden>
                            ›
                          </span>
                        </button>
                        {on && (
                          <div className="px-4 pb-4">
                            <AnnMeta a={a} hideDate />
                            <AnnBody a={a} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

    </>
  );
}

// 首頁的口號小提示：點了打開口號那則公告
export function SloganHint({ text }: { text: string }) {
  return (
    <button
      type="button"
      onClick={() => openAnnouncements("slogan")}
      className="flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-peach px-4 text-sm font-black text-ink transition active:scale-[0.98]"
    >
      <span className="animate-flicker" aria-hidden>
        🔥
      </span>
      {text}
      <span className="text-ink/45" aria-hidden>
        ›
      </span>
    </button>
  );
}

// 右下角圓形按鈕（2026/11/24 使用者要求）：固定在右下角，不移動；❓ 小騎士停在它正上方
// 會蓋到「＋ 回報一筆」或輸入框時先淡出、點不到（src/lib/use-fab-hide.ts）
function FabButton({ label, unread, onClick }: { label: string; unread: number; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const hidden = useFabHide(ref);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      data-fab
      data-help-video="announcements"
      className={`ann-fab fixed right-4 z-30 flex size-13 items-center justify-center rounded-full bg-fire shadow-[0_3px_0_#C2501C,0_10px_20px_-8px_rgb(194_80_28/0.7)] transition-opacity duration-300 ease-out motion-reduce:transition-none active:brightness-90 ${hidden ? "pointer-events-none opacity-0" : ""}`}
    >
      <QMegaphone className="size-9" />
      {unread > 0 && <span className="absolute right-0 top-0 size-3.5 rounded-full bg-[#E53935] ring-2 ring-white" aria-hidden />}
    </button>
  );
}
