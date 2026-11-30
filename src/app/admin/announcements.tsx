"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { saveAnnouncementAction, toggleAnnouncementAction, type AnnState } from "./announcement-actions";
import { compressAnnouncementImage } from "@/lib/compress-image";
import { Button, ErrorText, Input, Label, OkText } from "@/components/ui";
import { AUDIENCE_ROLES, EVERYONE, hasTarget, type Audience, type AudienceRole } from "@/lib/audience";
import { ADMIN_RECENT_DAYS, isAdminRecent, type AdminTab } from "@/lib/ann-tabs";

const MAX_IMAGES = 3;

export type PickPerson = { id: string; name: string; group: string; test: boolean };
export type PickGroup = { no: number; name: string };

export type AdminAnn = {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  linkLabel: string | null;
  pinned: boolean;
  important: boolean;
  status: "published" | "scheduled" | "removed";
  publishAt: string; // ISO（分「7 天內」用）
  publishLabel: string; // 11/22（日）08:00
  publishLocal: string; // 2026-11-22T08:00（給 datetime-local）
  images: { path: string; url: string | null }[];
  readCount: number;
  targetCount: number;
  unread: string[]; // 還沒按【我看過了】的名單
  audience: Audience;
  audienceText: string;
};

// 選對象（可複選）：預設所有人；選了其他條件就取消「所有人」，全部取消又回到所有人
function AudiencePicker({ value, onChange, people, groups }: { value: Audience; onChange: (a: Audience) => void; people: PickPerson[]; groups: PickGroup[] }) {
  const [q, setQ] = useState("");
  const set = (patch: Partial<Audience>) => {
    const next = { ...value, ...patch, all: false };
    onChange(hasTarget(next) ? next : EVERYONE);
  };
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((v) => v !== x) : [...list, x]);
  const chip = (on: boolean) => `min-h-11 rounded-full px-3.5 text-sm font-bold transition active:scale-95 ${on ? "bg-fire text-white" : "bg-white text-ink"}`;
  const key = q.trim();
  const found = key ? people.filter((p) => p.name.includes(key) && !value.members.includes(p.id)).slice(0, 8) : [];
  const picked = value.members.map((id) => people.find((p) => p.id === id)).filter((p): p is PickPerson => !!p);

  return (
    <fieldset className="space-y-3 rounded-2xl bg-mist/60 p-3">
      <legend className="sr-only">發給誰</legend>
      <p className="font-extrabold">👥 發給誰（可以複選）</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={value.all} onClick={() => onChange(EVERYONE)} className={chip(value.all)}>
          所有人
        </button>
        {AUDIENCE_ROLES.map((r: AudienceRole) => (
          <button key={r} type="button" aria-pressed={value.roles.includes(r)} onClick={() => set({ roles: toggle(value.roles, r) })} className={chip(value.roles.includes(r))}>
            {r}
          </button>
        ))}
        <button type="button" aria-pressed={value.novice} onClick={() => set({ novice: !value.novice })} className={chip(value.novice)}>
          新手（80 趟期間）
        </button>
        <button type="button" aria-pressed={value.finalists} onClick={() => set({ finalists: !value.finalists })} className={chip(value.finalists)}>
          入圍者（前 15 名）
        </button>
      </div>
      {value.finalists && <p className="text-sm font-bold text-ink/70">之後追進前 15 名的人會自動補發並跳出提醒；收到過的人掉出前 15 也還看得到。</p>}
      <div>
        <p className="mb-1.5 text-sm font-extrabold">某幾組</p>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <button key={g.no} type="button" aria-pressed={value.groups.includes(g.no)} onClick={() => set({ groups: toggle(value.groups, g.no).sort((x, y) => x - y) })} className={chip(value.groups.includes(g.no))}>
              {g.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-extrabold">特定學員（打名字搜尋，可以選多位）</span>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="打名字" className="bg-white" />
        </label>
        {key && (
          <div className="mt-2 flex flex-wrap gap-2">
            {found.length === 0 && <span className="text-sm font-bold text-ink/60">找不到這個名字</span>}
            {found.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  set({ members: [...value.members, p.id] });
                  setQ("");
                }}
                className={chip(false)}
              >
                ＋ {p.name}・{p.group}
                {p.test ? "・示範" : ""}
              </button>
            ))}
          </div>
        )}
        {picked.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {picked.map((p) => (
              <button key={p.id} type="button" aria-label={`拿掉 ${p.name}`} onClick={() => set({ members: value.members.filter((id) => id !== p.id) })} className={chip(true)}>
                {p.name} ✕
              </button>
            ))}
          </div>
        )}
      </div>
    </fieldset>
  );
}

function AnnForm({ a, nowLocal, onDone, people, groups }: { a?: AdminAnn; nowLocal: string; onDone?: () => void; people: PickPerson[]; groups: PickGroup[] }) {
  const [state, dispatch, pending] = useActionState<AnnState, FormData>(saveAnnouncementAction, {});
  const [audience, setAudience] = useState<Audience>(a?.audience ?? EVERYONE);
  const [compressing, setCompressing] = useState(false);
  const [keep, setKeep] = useState<string[]>(a?.images.map((i) => i.path) ?? []);
  const [picked, setPicked] = useState<File[]>([]);
  const [schedule, setSchedule] = useState(a?.status === "scheduled");
  useEffect(() => {
    if (state.ok && onDone) onDone();
  }, [state.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.delete("images");
    form.delete("keep_image");
    for (const p of keep) form.append("keep_image", p);
    if (!schedule) form.set("publish_at", "");
    form.set("audience", JSON.stringify(audience));
    setCompressing(true);
    try {
      for (const f of picked) form.append("images", await compressAnnouncementImage(f).catch(() => f));
    } finally {
      setCompressing(false);
    }
    startTransition(() => dispatch(form));
  }

  const room = MAX_IMAGES - keep.length - picked.length;
  const busy = pending || compressing;

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {a && <input type="hidden" name="id" value={a.id} />}
      <label className="block">
        <Label>標題</Label>
        <Input name="title" defaultValue={a?.title} required maxLength={60} />
      </label>
      <label className="block">
        <Label hint="網址會自動變成可以點的連結">內容</Label>
        <textarea
          name="body"
          defaultValue={a?.body}
          rows={5}
          className="w-full rounded-2xl bg-bg px-4 py-3 text-base outline-none ring-2 ring-transparent focus:bg-white focus:ring-fire/50"
        />
      </label>

      {/* 附圖 */}
      <div>
        <Label hint={`最多 ${MAX_IMAGES} 張，上傳前會先縮小`}>🖼️ 附圖</Label>
        <div className="flex flex-wrap gap-2">
          {a?.images
            .filter((i) => keep.includes(i.path))
            .map((i) => (
              <div key={i.path} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.url ? <img src={i.url} alt="" className="size-20 rounded-2xl object-cover" /> : <span className="flex size-20 items-center justify-center rounded-2xl bg-mist text-xs">圖片</span>}
                <button type="button" onClick={() => setKeep((k) => k.filter((p) => p !== i.path))} className="absolute -right-2 -top-2 size-8 rounded-full bg-white text-sm font-black shadow" aria-label="拿掉這張圖">
                  ✕
                </button>
              </div>
            ))}
          {picked.map((f, idx) => (
            <div key={idx} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(f)} alt="" className="size-20 rounded-2xl object-cover" />
              <button type="button" onClick={() => setPicked((p) => p.filter((_, i) => i !== idx))} className="absolute -right-2 -top-2 size-8 rounded-full bg-white text-sm font-black shadow" aria-label="拿掉這張圖">
                ✕
              </button>
            </div>
          ))}
          {room > 0 && (
            <label className="flex size-20 cursor-pointer flex-col items-center justify-center rounded-2xl bg-bg text-sm font-bold text-ink/60 hover:bg-peach">
              <span className="text-2xl">＋</span>加圖
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []).slice(0, room);
                  setPicked((p) => [...p, ...files]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <Label hint="選填">連結網址</Label>
          <Input name="link_url" defaultValue={a?.linkUrl ?? ""} placeholder="https://" inputMode="url" />
        </label>
        <label className="block">
          <Label hint="選填">連結按鈕文字</Label>
          <Input name="link_label" defaultValue={a?.linkLabel ?? ""} placeholder="例：打開報名表" />
        </label>
      </div>

      <AudiencePicker value={audience} onChange={setAudience} people={people} groups={groups} />

      {/* 發布時間 */}
      {a?.status !== "published" && (
        <div className="rounded-2xl bg-mist/60 p-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSchedule(false)} className={`min-h-11 rounded-full px-4 font-bold ${!schedule ? "bg-fire text-white" : "bg-white"}`}>
              ⚡ 立刻發布
            </button>
            <button type="button" onClick={() => setSchedule(true)} className={`min-h-11 rounded-full px-4 font-bold ${schedule ? "bg-fire text-white" : "bg-white"}`}>
              ⏰ 預約發布
            </button>
          </div>
          {schedule && (
            <label className="mt-3 block">
              <Label hint="時間到才讓學員看到">發布時間</Label>
              <Input type="datetime-local" name="publish_at" min={nowLocal} defaultValue={a?.status === "scheduled" ? a.publishLocal : ""} required className="bg-white" />
            </label>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-cream px-4 font-bold">
          <input type="checkbox" name="pinned" defaultChecked={a?.pinned} className="size-5 accent-[#F47A38]" /> 📌 置頂
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-cream px-4 font-bold">
          <input type="checkbox" name="important" defaultChecked={a?.important} className="size-5 accent-[#F47A38]" /> ❗ 重要（學員打開首頁時先跳到這則）
        </label>
      </div>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <Button disabled={busy}>{compressing ? "處理圖片中…" : pending ? "儲存中…" : a ? "儲存修改" : schedule ? "⏰ 預約發布" : "📢 發布公告"}</Button>
    </form>
  );
}

function ToggleBtn({ id, field, children, tone = "bg-white" }: { id: string; field: string; children: React.ReactNode; tone?: string }) {
  return (
    <form action={toggleAnnouncementAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <button className={`min-h-11 rounded-full px-3.5 text-sm font-bold text-ink transition active:scale-95 ${tone}`}>{children}</button>
    </form>
  );
}

const STATUS = {
  published: { label: "已發布", cls: "bg-[#DDF2E3] text-ink" },
  scheduled: { label: "預約中", cls: "bg-gold text-ink" },
  removed: { label: "已下架", cls: "bg-mist text-ink" },
} as const;

// 一則公告的完整卡片：狀態、已讀人數、內容、按鈕
function AnnCard({ a, editing, setEditing, nowLocal, people, groups }: { a: AdminAnn; editing: boolean; setEditing: (id: string | null) => void; nowLocal: string; people: PickPerson[]; groups: PickGroup[] }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink/65">
        <span className={`rounded-full px-2 py-0.5 ${STATUS[a.status].cls}`}>
          {STATUS[a.status].label}
          {a.status === "scheduled" ? `・${a.publishLabel}` : ""}
        </span>
        {a.pinned && <span>📌 置頂</span>}
        {a.important && <span className="rounded-full bg-gold px-2 py-0.5 text-ink">重要</span>}
        {a.images.length > 0 && <span>🖼️ {a.images.length}</span>}
        {a.status !== "scheduled" && <span>{a.publishLabel}</span>}
        <span className="rounded-full bg-white px-2 py-0.5">👥 {a.audienceText}</span>
      </div>
      <p className="mt-1 text-lg font-black">{a.title}</p>
      {a.status === "published" && (
        <details className="mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-extrabold">
            已讀 {a.readCount}／對象 {a.targetCount} 人{a.unread.length > 0 ? `・看還沒讀的 ${a.unread.length} 人 ›` : a.targetCount ? "・全部看過了 🎉" : ""}
          </summary>
          {a.unread.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {a.unread.map((name, i) => (
                <li key={`${name}-${i}`} className="rounded-full bg-white px-2.5 py-1 text-sm font-bold">
                  {name}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
      {editing ? (
        <div className="mt-3">
          <AnnForm a={a} nowLocal={nowLocal} onDone={() => setEditing(null)} people={people} groups={groups} />
          <button type="button" onClick={() => setEditing(null)} className="mt-2 min-h-11 w-full rounded-full font-bold text-ink/60">
            取消修改
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-ink/70">{a.body}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(a.id)} className="min-h-11 rounded-full bg-white px-3.5 text-sm font-bold">
              ✏️ 修改
            </button>
            {a.status === "scheduled" && (
              <ToggleBtn id={a.id} field="publish_now" tone="bg-gold">
                ⚡ 立即發布
              </ToggleBtn>
            )}
            <ToggleBtn id={a.id} field="pinned">{a.pinned ? "取消置頂" : "📌 置頂"}</ToggleBtn>
            <ToggleBtn id={a.id} field="important">{a.important ? "取消重要" : "❗ 標記重要"}</ToggleBtn>
            <ToggleBtn id={a.id} field="removed" tone={a.status === "removed" ? "bg-white" : "bg-[#FFE4E0]"}>
              {a.status === "removed" ? "重新上架" : "下架"}
            </ToggleBtn>
          </div>
        </>
      )}
    </>
  );
}

const TABS: { key: AdminTab; label: string; empty: string }[] = [
  { key: "published", label: "已發布", empty: "還沒有發布的公告" },
  { key: "scheduled", label: "預約發布", empty: "沒有預約中的公告" },
  { key: "removed", label: "已下架", empty: "沒有下架的公告" },
];

// 管理頁「📢 公告」區（2026/11/20 使用者要求；預約發布、附圖 11/21 加）
// 2026/11/29：「＋ 發布新公告」固定在最上面；下面分頁「已發布／預約發布／已下架」，預設已發布；
// 已發布 7 天內的完整顯示，更早的收成一行（標題、日期、已讀人數），點開才有完整內容和按鈕。分頁在手機上切，不回伺服器
export function AnnouncementAdmin({ list, people, groups, nowLocal }: { list: AdminAnn[]; people: PickPerson[]; groups: PickGroup[]; nowLocal: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>("published");
  const [openOld, setOpenOld] = useState<Set<string>>(new Set());
  const [now] = useState(() => Date.now());
  const shown = list.filter((a) => a.status === tab);
  const recent = tab === "published" ? shown.filter((a) => isAdminRecent(a.publishAt, now)) : shown;
  const older = tab === "published" ? shown.filter((a) => !isAdminRecent(a.publishAt, now)).sort((x, y) => y.publishAt.localeCompare(x.publishAt)) : [];
  const cardCls = (a: AdminAnn) => `rounded-3xl p-4 ${a.status === "removed" ? "bg-mist/60" : a.pinned ? "bg-cream" : "bg-bg"}`;

  return (
    <div className="space-y-4">
      <details className="rounded-3xl bg-peach/60 p-4">
        <summary className="flex min-h-11 cursor-pointer items-center font-extrabold">＋ 發布新公告</summary>
        <div className="mt-3">
          <AnnForm nowLocal={nowLocal} people={people} groups={groups} />
        </div>
      </details>

      <div role="tablist" aria-label="公告分類" className="grid grid-cols-3 gap-1.5 rounded-full bg-bg p-1">
        {TABS.map((t) => {
          const n = list.filter((a) => a.status === t.key).length;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`min-h-11 rounded-full px-1 text-sm font-extrabold transition ${tab === t.key ? "bg-fire text-white" : "text-ink/75"}`}
            >
              {t.label}
              <span className="ml-1 font-bold opacity-80">{n}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="space-y-3">
        {shown.length === 0 && <p className="rounded-3xl bg-bg p-4 text-center font-bold text-ink/60">{TABS.find((t) => t.key === tab)?.empty}</p>}
        {recent.length > 0 && (
          <ul className="space-y-3">
            {recent.map((a) => (
              <li key={a.id} className={cardCls(a)}>
                <AnnCard a={a} editing={editing === a.id} setEditing={setEditing} nowLocal={nowLocal} people={people} groups={groups} />
              </li>
            ))}
          </ul>
        )}
        {older.length > 0 && (
          <>
            <p className="pt-1 text-sm font-extrabold text-ink/65">{ADMIN_RECENT_DAYS} 天前發布的（點開看內容和按鈕）</p>
            <ul className="space-y-2">
              {older.map((a) => {
                const on = openOld.has(a.id);
                return (
                  <li key={a.id} className={on ? cardCls(a) : "rounded-2xl bg-bg"}>
                    <button
                      type="button"
                      aria-expanded={on}
                      onClick={() =>
                        setOpenOld((s) => {
                          const n = new Set(s);
                          if (!n.delete(a.id)) n.add(a.id);
                          return n;
                        })
                      }
                      className={`flex min-h-12 w-full items-center gap-2 text-left ${on ? "mb-2" : "px-4 py-2"}`}
                    >
                      <span className="min-w-0 flex-1 truncate font-extrabold">{a.title}</span>
                      <span className="shrink-0 text-xs font-bold text-ink/60">
                        {a.publishLabel.split(" ")[0]}・已讀 {a.readCount}/{a.targetCount}
                      </span>
                      <span className={`shrink-0 font-black text-ink/40 transition ${on ? "rotate-90" : ""}`} aria-hidden>
                        ›
                      </span>
                    </button>
                    {on && <AnnCard a={a} editing={editing === a.id} setEditing={setEditing} nowLocal={nowLocal} people={people} groups={groups} />}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
