"use client";

import { startTransition, useActionState, type FormEvent } from "react";

// 用 onSubmit 呼叫 server action，避免 React 19 的 <form action> 在送出後自動清空表單；
// 驗證失敗時學員已填的內容會保留。submitter 一起帶入，按鈕的 name/value（intent）才會送出。
export function useFormAction<S>(fn: (prev: Awaited<S>, form: FormData) => Promise<S>, initial: Awaited<S>) {
  const [state, dispatch, pending] = useActionState<S, FormData>(fn, initial);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(form));
  };
  return [state, onSubmit, pending] as const;
}
