import type { ComponentProps, ReactNode } from "react";

// 外送王共用外觀：圓潤大圓角、柔和陰影、不用灰框線；按鈕至少 44px 高（手機好按）

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-[28px] bg-white p-5 shadow-[var(--shadow-soft)] ${className}`}>
      {children}
    </section>
  );
}

export function CardTitle({ icon, children, aside }: { icon?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        {icon && <span aria-hidden>{icon}</span>}
        {children}
      </h2>
      {aside}
    </div>
  );
}

// data-fab-avoid：右下角的公告圓形按鈕會自動避開（不擋住「送出」這類按鈕）
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      data-fab-avoid
      className={`btn-3d mb-1 min-h-13 w-full rounded-full bg-fire px-5 py-3 text-xl font-black text-white hover:brightness-105 disabled:opacity-50 disabled:shadow-none ${className}`}
      {...props}
    />
  );
}

export function SoftButton({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      data-fab-avoid
      className={`min-h-11 w-full rounded-full bg-peach px-5 py-2.5 text-base font-bold text-ink transition active:scale-[0.97] hover:brightness-95 disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

// 舊名字保留給管理頁用
export const SecondaryButton = SoftButton;

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      className={`min-h-12 w-full rounded-2xl bg-bg px-4 py-3 text-lg text-ink outline-none ring-2 ring-transparent transition placeholder:text-ink/35 focus:bg-white focus:ring-fire/50 ${className}`}
      {...props}
    />
  );
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return (
    <select
      className={`min-h-12 w-full rounded-2xl bg-bg px-4 py-3 text-lg text-ink outline-none ring-2 ring-transparent focus:bg-white focus:ring-fire/50 ${className}`}
      {...props}
    />
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <span className="mb-1.5 block font-bold">
      {children}
      {hint && <span className="ml-1 text-sm font-normal text-ink/55">{hint}</span>}
    </span>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="animate-rise rounded-2xl bg-[#FFE4E0] px-4 py-3 font-medium text-[#B23A2A]">
      😵 {children}
    </p>
  );
}

export function OkText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="status" className="animate-rise rounded-2xl bg-mist px-4 py-3 font-medium text-ink">
      ✨ {children}
    </p>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <span className="text-ink/60">{label}</span>
      <span className="text-right font-bold">{value || "—"}</span>
    </div>
  );
}

// 勾選框做成大顆膠囊
export function CheckPill({ name, checked, onChange, children, sub }: {
  name: string; checked: boolean; onChange: (v: boolean) => void; children: ReactNode; sub?: string;
}) {
  return (
    <label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 transition ${checked ? "bg-peach" : "bg-bg"}`}>
      <input type="checkbox" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[#EE6A2A]" />
      <span>
        <span className="font-bold">{children}</span>
        {sub && <span className="block text-sm text-ink/60">{sub}</span>}
      </span>
    </label>
  );
}

// 頁面主體（頁首以外）的左右留白。電腦（lg）內容框很寬：首頁、排行榜用 wide 善用寬度；
// 其他頁（登入、設定、管理）在電腦上置中、維持好讀的寬度（2026/11/21）
export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={`space-y-4 px-4 ${wide ? "lg:px-8" : "lg:mx-auto lg:max-w-3xl"}`}>{children}</div>;
}
