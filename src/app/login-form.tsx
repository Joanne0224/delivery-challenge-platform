"use client";

import { loginAction, type LoginState } from "./login-actions";
import { useFormAction } from "@/lib/use-form-action";
import { Button, Card, CardTitle, ErrorText, Input, Label, SoftButton } from "@/components/ui";

const initial: LoginState = { step: "input" };

export default function LoginForm() {
  const [state, onSubmit, pending] = useFormAction(loginAction, initial);

  if (state.step === "confirm") {
    const p = state.preview;
    return (
      <form onSubmit={onSubmit} className="animate-pop space-y-3">
        <input type="hidden" name="phone" value={state.phone} />
        <input type="hidden" name="name" value={state.name} />
        <Card className="text-center">
          <p className="text-5xl" aria-hidden>
            👋
          </p>
          <h2 className="mt-2 text-2xl font-black">你是 {p.name} 嗎？</h2>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <span className="rounded-full bg-mist px-4 py-2 font-bold">👥 {p.group}</span>
            {p.leader && <span className="rounded-full bg-peach px-4 py-2 font-bold">🧡 外送關懷長 {p.leader}</span>}
          </div>
          {state.fill && (
            <p className="mt-4 rounded-2xl bg-cream px-4 py-3 text-left text-sm font-medium">
              報名表上沒有你的手機，按「是我」後會把 {state.phone} 記下來，之後都用這支登入；要改請在群組留言並 @管理員。
            </p>
          )}
        </Card>
        <Button name="intent" value="confirm" disabled={pending}>
          {pending ? "登入中…" : "是我，出發！🛵"}
        </Button>
        <SoftButton name="intent" value="back" disabled={pending}>
          不是我，重新輸入
        </SoftButton>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Card>
        <CardTitle icon="🔑">登入</CardTitle>
        <p className="-mt-1 mb-4 text-ink/65">請輸入你報名時留的手機和姓名</p>
        <div className="space-y-4">
          <label className="block">
            <Label>📱 手機號碼</Label>
            <Input name="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="0912345678" defaultValue={state.phone} required />
          </label>
          <label className="block">
            <Label>🙂 姓名</Label>
            <Input name="name" autoComplete="name" placeholder="中文全名" defaultValue={state.name} required />
          </label>
        </div>
      </Card>
      <ErrorText>{state.error}</ErrorText>
      <Button disabled={pending}>{pending ? "查詢中…" : "下一步"}</Button>
    </form>
  );
}
