"use client";

import { useState, useTransition } from "react";
import { logoutAction } from "@/app/login-actions";
import { ConfirmDialog } from "./confirm-dialog";

// 右上角小小的淡色登出鈕，按了先跳網站自己的確認卡片（避免誤按；登入平常會一直保持到比賽結束）
export function LogoutButton() {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="logout-btn min-h-11 shrink-0 whitespace-nowrap rounded-full bg-white/70 px-3.5 text-sm font-bold text-ink hover:bg-white/85"
      >
        登出
      </button>
      <ConfirmDialog
        open={open}
        icon="🛵💤"
        title="今天先騎到這裡？"
        confirmText={pending ? "登出中…" : "確定登出"}
        cancelText="繼續留著"
        onCancel={() => setOpen(false)}
        onConfirm={() => start(() => logoutAction())}
      >
        登出後要重新輸入手機和姓名才能回報。
      </ConfirmDialog>
    </>
  );
}
