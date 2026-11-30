"use client";

import { useEffect, useRef, type ReactNode } from "react";

// 網站自己的確認卡片（取代瀏覽器內建跳窗：內建的標題會出現網址或「Code」，也和整體配色不搭）
export function ConfirmDialog({
  open,
  icon = "🤔",
  title,
  children,
  confirmText,
  cancelText = "先不要",
  danger = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
  altText,
  onAlt,
}: {
  open: boolean;
  icon?: string;
  title: string;
  children?: ReactNode;
  confirmText: string;
  cancelText?: string;
  danger?: boolean;
  confirmDisabled?: boolean; // 例：要先輸入指定文字才能按
  onConfirm: () => void;
  onCancel: () => void;
  altText?: string; // 第三個選項（夾在確認和取消中間，例：「不存，直接換」）
  onAlt?: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    // 有三個選項時預設停在確認（例：儲存再換）；只有兩個時照舊停在取消，免得誤按
    if (altText) confirmRef.current?.focus();
    else if (!confirmDisabled) cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 text-left text-ink backdrop-blur-[2px] sm:items-center" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="animate-pop w-full max-w-sm rounded-[28px] bg-white p-6 text-center shadow-[var(--shadow-soft)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-5xl" aria-hidden>
          {icon}
        </p>
        <h2 id="confirm-title" className="mt-3 text-xl font-extrabold">
          {title}
        </h2>
        {children && <div className="mt-2 text-ink/70">{children}</div>}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`min-h-12 rounded-full px-5 py-3 text-lg font-extrabold text-white transition active:scale-[0.97] disabled:opacity-40 ${danger ? "bg-[#E8574A]" : "bg-fire"}`}
          >
            {confirmText}
          </button>
          {altText && onAlt && (
            <button type="button" onClick={onAlt} className="min-h-12 rounded-full border-2 border-ink/15 bg-white px-5 py-3 font-extrabold text-ink active:scale-[0.97]">
              {altText}
            </button>
          )}
          <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-12 rounded-full bg-bg px-5 py-3 font-bold text-ink/80 active:scale-[0.97]">
            {cancelText}
          </button>
        </div>
      </div>
    </div>
  );
}
