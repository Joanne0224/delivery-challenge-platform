// 誰還沒登入、還沒設定（純計算，有測試：login-state.test.ts；2026/11/23）
// phone_bound_at＝第一次登入的時間（登入、補全名、自行註冊都會寫），登出也不會清掉
import { addDays, mondayOf } from "./uber-time";

export type LoginState = "none" | "no_setup" | "ready";

export const LOGIN_LABEL: Record<LoginState, string> = { none: "⚪ 還沒登入", no_setup: "🟡 還沒做首次設定", ready: "🟢 已就緒" };

export function loginState(firstLoginAt: string | null | undefined, setupDone: boolean): LoginState {
  if (setupDone) return "ready";
  return firstLoginAt ? "no_setup" : "none";
}

export function countLogin(list: { login: LoginState }[]) {
  return {
    none: list.filter((m) => m.login === "none").length,
    no_setup: list.filter((m) => m.login === "no_setup").length,
    ready: list.filter((m) => m.login === "ready").length,
  };
}

// 開跑第一週（到開跑那個 Uber 週的週日）放在組員頁最上面、特別醒目，之後縮小
export const isFirstWeek = (today: string, compStart: string) => today <= addDays(mondayOf(compStart), 6);
