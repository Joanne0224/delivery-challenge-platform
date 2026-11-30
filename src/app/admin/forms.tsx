"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { END_TEST_PHRASE } from "@/lib/texts";
import { useFormAction } from "@/lib/use-form-action";
import { saveBadgeThresholdsAction, addMemberAction, resetPhoneAction, setLeftAction, toggleCompetesAction, toggleSelfRegisterAction,
  toggleFeatureAction, updateMemberAction, startTestModeAction, endTestModeAction, type AdminState } from "./actions";
import { Button, ErrorText, Input, Label, OkText, SecondaryButton, Select } from "@/components/ui";

type GroupOpt = { no: number; name: string };
const ROLES = ["學員", "外送關懷長", "大隊長", "管理員"] as const;

function GroupSelect({ groups, value }: { groups: GroupOpt[]; value: number | null }) {
  return (
    <Select name="group_no" defaultValue={value == null ? "" : String(value)}>
      <option value="">待分組</option>
      {groups.map((g) => (
        <option key={g.no} value={g.no}>
          {g.name}
        </option>
      ))}
    </Select>
  );
}

export function AddMemberForm({ groups }: { groups: GroupOpt[] }) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(addMemberAction, {});
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <Label>姓名</Label>
        <Input name="name" required />
      </label>
      <label className="block">
        <Label hint="不知道可以空白，本人第一次登入時補填">手機</Label>
        <Input name="phone" type="tel" inputMode="numeric" />
      </label>
      <label className="block">
        <Label>組別</Label>
        <GroupSelect groups={groups} value={null} />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="prior_uber" className="size-5 accent-[#F47A38]" /> 之前註冊過 Uber
      </label>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <Button disabled={pending}>{pending ? "新增中…" : "新增"}</Button>
    </form>
  );
}

type MemberProps = {
  id: string;
  name: string;
  note: string | null;
  group_no: number | null;
  roles: string[];
  aliases: string[];
};

export function EditMemberForm({ m, groups }: { m: MemberProps; groups: GroupOpt[] }) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(updateMemberAction, {});
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="id" value={m.id} />
      <label className="block">
        <Label hint="改名後舊名字會自動留成暱稱">姓名</Label>
        <Input name="name" defaultValue={m.name} required />
      </label>
      <label className="block">
        <Label hint="例：待確認全名；確認後清空">備註</Label>
        <Input name="note" defaultValue={m.note ?? ""} />
      </label>
      <label className="block">
        <Label>組別</Label>
        <GroupSelect groups={groups} value={m.group_no} />
      </label>
      <fieldset>
        <Label>身分（可複選）</Label>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {ROLES.map((r) => (
            <label key={r} className="flex items-center gap-1.5">
              <input type="checkbox" name={`role_${r}`} defaultChecked={m.roles.includes(r)} className="size-5 accent-[#F47A38]" /> {r}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <Label hint="用逗號分開，例：Amy">暱稱（也能用來登入）</Label>
        <Input name="aliases" defaultValue={m.aliases.join("，")} />
      </label>
      <label className="block">
        <Label hint="選填">備註／理由</Label>
        <Input name="reason" />
      </label>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <Button disabled={pending}>{pending ? "儲存中…" : "儲存"}</Button>
    </form>
  );
}

// 開關外觀：一按就切換
function SwitchForm({ action, on, title, status, id }: {
  action: (prev: AdminState, form: FormData) => Promise<AdminState>; on: boolean; title: string; status: string; id?: string;
}) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(action, {});
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="font-medium">{title}</span>
          <span className="block text-sm text-ink/60">{status}</span>
        </span>
        <button
          disabled={pending}
          role="switch"
          aria-checked={on}
          aria-label={title}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? "bg-fire" : "bg-ink/20"} disabled:opacity-50`}
        >
          <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-1"}`} />
        </button>
      </div>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
    </form>
  );
}

// 不參加排名開關（管理員切換）
export function CompetesToggle({ id, competes }: { id: string; competes: boolean }) {
  return (
    <SwitchForm action={toggleCompetesAction} id={id} on={!competes} title="不參加排名"
      status={competes ? "目前：參加外送王排名" : "目前：不參加（照常回報，不上排行榜）"} />
  );
}

// 開放註冊開關（預設關閉）
// 功能開關（2026/11/28）：打卡計工時、補貼
export function FeatureToggles({ punch, extra, ready }: { punch: boolean; extra: boolean; ready: boolean }) {
  return (
    <div className="space-y-4">
      <SwitchForm action={toggleFeatureAction} id="punch" on={punch} title="🛵 打卡計工時"
        status={punch ? "目前：開，學員首頁有「開始外送」，工作卡欄位叫「外送時間」" : "目前：關，學員看不到打卡，工作卡欄位是「外送上線時間」（半夜自動收工照常）"} />
      <SwitchForm action={toggleFeatureAction} id="extra" on={extra} title="💰 補貼"
        status={extra ? "目前：開，工作卡有「＋ 有補貼入帳？」，補貼算進它補的那兩週的收入和時薪" : "目前：關，各頁不顯示補貼，時薪和本週收入不含補貼"} />
      <p className="text-sm text-ink/60">示範帳號不受開關限制，一直看得到（錄影片用）。關掉時已經存的打卡和補貼都保留。改了 1 分鐘內全站生效。</p>
      {!ready && <p className="rounded-xl bg-gold px-3 py-2 text-sm font-bold">資料表還沒有開關欄位（SQL 等你同意後才執行），現在兩個功能都是關的，切換會失敗。</p>}
    </div>
  );
}

export function SelfRegisterToggle({ open }: { open: boolean }) {
  return (
    <SwitchForm action={toggleSelfRegisterAction} on={open} title="開放註冊"
      status={open ? "目前：開放，沒填報名表的人可以在登入頁自己新建一筆" : "目前：關閉（只有「待確認全名」的人能補全名）"} />
  );
}

export function ResetPhoneForm({ id }: { id: string }) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(resetPhoneAction, {});
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <Label hint="空白＝讓本人下次登入時自己補填">新手機</Label>
        <Input name="new_phone" type="tel" inputMode="numeric" />
      </label>
      <label className="block">
        <Label>理由（必填）</Label>
        <Input name="reason" required />
      </label>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <SecondaryButton disabled={pending}>{pending ? "處理中…" : "重設手機"}</SecondaryButton>
    </form>
  );
}

export function LeftForm({ id, left }: { id: string; left: boolean }) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(setLeftAction, {});
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label className="block">
        <Label>理由（必填）</Label>
        <Input name="reason" required />
      </label>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <SecondaryButton disabled={pending} className={left ? "" : "text-red-700 ring-red-200"}>
        {pending ? "處理中…" : left ? "取消退出（恢復）" : "標記退出"}
      </SecondaryButton>
    </form>
  );
}

// 測試模式：【測試開始】／【測試結束，清除資料，開始使用】（要輸入「開始使用」）
export function TestModePanel({ on, startedLabel, autoEndLabel, testReports, canStart }: {
  on: boolean; startedLabel: string | null; autoEndLabel: string; testReports: number; canStart: boolean;
}) {
  const [startState, onStart, starting] = useFormAction<AdminState>(startTestModeAction, {});
  const [endState, setEndState] = useState<AdminState>({});
  const [ending, startEnding] = useTransition();
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState("");

  function end() {
    const form = new FormData();
    form.set("phrase", phrase);
    startEnding(async () => {
      setEndState(await endTestModeAction({}, form));
      setOpen(false);
      setPhrase("");
    });
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${on ? "bg-gold" : "bg-peach"}`} aria-hidden>
          🧪
        </span>
        <div>
          <p className="text-lg font-extrabold">測試模式{on ? "：進行中" : ""}</p>
          <p className="text-sm text-ink/60">
            {on ? `${startedLabel} 開始・已有 ${testReports} 筆測試回報・${autoEndLabel} 自動結束` : "讓夥伴先試用、看排行榜怎麼變；結束時只清掉測試回報。"}
          </p>
        </div>
      </div>

      {on ? (
        <SecondaryButton type="button" onClick={() => setOpen(true)} className="bg-[#FFE4E0] text-[#B23A2A] hover:bg-[#FFD6CF]">
          🧹 測試結束，清除資料，開始使用
        </SecondaryButton>
      ) : (
        <form onSubmit={onStart}>
          <Button disabled={starting || !canStart}>
            {starting ? "開始中…" : canStart ? "🧪 測試開始" : "測試時間已過"}
          </Button>
        </form>
      )}
      <ul className="mt-3 space-y-1 text-xs text-ink/55">
        <li>・測試中所有新的回報都標記為測試，不分日期都算進外送王累計和排行榜</li>
        <li>・每一頁最上面會出現「🧪 測試中，資料會清除」</li>
        <li>・結束時只刪測試回報；名單、綁好的手機、首次設定、管理紀錄都保留</li>
        <li>・忘了按結束，{autoEndLabel} 會自動結束並清掉測試回報</li>
      </ul>
      <div className="mt-3 space-y-2">
        <ErrorText>{startState.error ?? endState.error}</ErrorText>
        <OkText>{startState.ok ?? endState.ok}</OkText>
      </div>

      <ConfirmDialog
        open={open}
        icon="🧹"
        title="結束測試，清除測試資料？"
        confirmText={ending ? "清除中…" : "清除並開始使用"}
        danger
        confirmDisabled={phrase.trim() !== END_TEST_PHRASE || ending}
        onCancel={() => {
          setOpen(false);
          setPhrase("");
        }}
        onConfirm={end}
      >
        <p>會刪掉 {testReports} 筆測試回報，排行榜歸零，回到正式模式。這個動作不能復原。</p>
        <label className="mt-4 block text-left">
          <span className="mb-1.5 block text-sm font-bold">請輸入「{END_TEST_PHRASE}」四個字</span>
          <Input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder={END_TEST_PHRASE} autoFocus aria-label={`輸入${END_TEST_PHRASE}`} />
        </label>
      </ConfirmDialog>
    </div>
  );
}

// 🏅 徽章門檻（2026/11/25，只有管理員）：外送王累計 6 枚的趟數
const KING_NAMES = ["起步", "穩定", "拚勁", "狂人", "爐火純青", "登峰造極"];
export function BadgeThresholdForm({ values }: { values: number[] }) {
  const [state, onSubmit, pending] = useFormAction<AdminState>(saveBadgeThresholdsAction, {});
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="rounded-2xl bg-cream px-3 py-2 text-sm font-extrabold">⚠️ 調高門檻後，已經拿到的人可能會失去徽章，比賽中請盡量只調低、不要調高。</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {KING_NAMES.map((n, i) => (
          <label key={n} className="block">
            <Label>{n}</Label>
            <div className="flex items-center gap-1.5">
              <Input name={`t${i}`} defaultValue={values[i]} inputMode="numeric" pattern="[0-9]*" required className="font-game" />
              <span className="shrink-0 text-sm font-bold text-ink/60">趟</span>
            </div>
          </label>
        ))}
      </div>
      <p className="text-xs font-bold text-ink/55">由小到大；改完約 1 分鐘內全站生效。調低後新拿到徽章的人，下次打開首頁會補跳慶祝。</p>
      <ErrorText>{state.error}</ErrorText>
      <OkText>{state.ok}</OkText>
      <SecondaryButton disabled={pending}>{pending ? "儲存中…" : "儲存門檻"}</SecondaryButton>
    </form>
  );
}
