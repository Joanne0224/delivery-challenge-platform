import { NextResponse } from "next/server";
import { getCurrentMember, getViewAs } from "@/lib/session";
import { handleSubmit } from "@/lib/submit-core";
import type { SubmitBody } from "@/lib/submit-types";

// 回報、工作卡送出（2026/11/23）：用一般網址而不是表單動作，手機才分得出「沒網路」和「伺服器不收」，可以暫存重送
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  // 只收自己網站送來的
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "來源不對" }, { status: 403 });
  const me = await getCurrentMember();
  if (!me) return NextResponse.json({ error: "登入過期，請重新登入。" }, { status: 401 });
  if (await getViewAs()) return NextResponse.json({ error: "預覽中只能看，不能改。" }, { status: 403 });
  let body: SubmitBody;
  try {
    body = (await req.json()) as SubmitBody;
  } catch {
    return NextResponse.json({ error: "送出的內容不完整，請重新填一次。" }, { status: 422 });
  }
  try {
    const { status, state } = await handleSubmit(me, body);
    return NextResponse.json(state, { status, headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("送出失敗", e);
    return NextResponse.json({ error: "系統暫時連不上" }, { status: 503 }); // 手機會當成網路問題，暫存後重送
  }
}
